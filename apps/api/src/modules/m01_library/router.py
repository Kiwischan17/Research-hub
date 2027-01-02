import csv
import io
from datetime import datetime, timezone
from typing import Literal
from urllib.parse import quote
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session, get_project_role, get_workspace_role, require_project_role, require_workspace_role
from core.validation import sanitize_csv_cell, validate_doi, validate_safe_http_url
from modules.m00_core.models import AuditLog, Project, ProjectMember, User, Workspace, WorkspaceMember
from modules.m01_library.models import LibraryEditRequest, LibraryEntry, LibraryEntryPermission, LiteratureMatrixRow, Paper
from modules.m05_notifications.models import Notification

router = APIRouter(tags=["M01 Research Library"])


class DoiLookupIn(BaseModel):
    doi: str = Field(min_length=4, max_length=200)


class PaperCreateIn(BaseModel):
    doi: str | None = None
    title: str = Field(min_length=2, max_length=500)
    authors: list[str] = Field(default_factory=list)
    venue: str | None = None
    published_year: int | None = None
    abstract: str | None = None
    source_url: str | None = None
    tags: list[str] = Field(default_factory=list)
    is_pinned: bool = False


class MatrixUpdateIn(BaseModel):
    reading_status: Literal["unread", "reading", "synthesized"] | None = None
    assigned_to: UUID | None = None
    is_pinned: bool | None = None
    research_gap: str | None = None
    methodology: str | None = None
    dataset_used: str | None = None
    key_findings: str | None = None
    private_notes: str | None = None


class LinkedScopeOut(BaseModel):
    scope_type: Literal["personal", "workspace", "project"]
    target_id: UUID | None = None


class EntryEditorOut(BaseModel):
    user_id: UUID
    full_name: str
    granted_at: datetime


class EditRequestSummaryOut(BaseModel):
    id: UUID
    status: str
    reason: str | None = None
    created_at: datetime


class EditRequestCreateIn(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class EditRequestDetailOut(BaseModel):
    id: UUID
    library_entry_id: UUID
    paper_title: str
    scope_type: str
    scope_label: str
    workspace_id: UUID | None = None
    project_id: UUID | None = None
    requester_id: UUID
    requester_name: str
    owner_id: UUID
    owner_name: str
    reason: str | None = None
    status: str
    created_at: datetime
    decided_at: datetime | None = None
    can_decide: bool = False
    can_cancel: bool = False
    warning_includes_delete: bool = True


class LibraryEntryOut(BaseModel):
    id: UUID
    scope_type: str = "project"
    workspace_id: UUID | None = None
    project_id: UUID | None = None
    paper_id: UUID
    added_by: UUID
    added_by_name: str | None = None
    doi: str | None = None
    title: str
    authors: list
    venue: str | None = None
    published_year: int | None = None
    reading_status: str
    assigned_to: UUID | None = None
    tags: list[str]
    is_pinned: bool
    private_notes: str | None = None
    research_gap: str | None = None
    methodology: str | None = None
    dataset_used: str | None = None
    key_findings: str | None = None
    linked_scopes: list[LinkedScopeOut] = Field(default_factory=list)
    can_edit: bool = False
    can_delete: bool = False
    can_manage_access: bool = False
    can_request_edit: bool = False
    my_edit_request: EditRequestSummaryOut | None = None
    editors: list[EntryEditorOut] = Field(default_factory=list)


class CopyLibraryEntryIn(BaseModel):
    target_scope: Literal["personal", "workspace", "project"]
    target_id: UUID | None = None


async def _crossref_lookup(raw_doi: str) -> dict:
    doi = validate_doi(raw_doi)
    encoded_doi = quote(doi, safe="")
    url = f"https://api.crossref.org/works/{encoded_doi}"
    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
            resp = await client.get(url, headers={"User-Agent": "ResearchOS/0.3 (mailto:security@researchos.local)"})
            if resp.status_code != 200:
                raise ProblemDetailException(404, "DOI Not Found", f"Crossref returned {resp.status_code} for DOI {doi}.")
            msg = resp.json().get("message", {})
            title = (msg.get("title") or ["Untitled"])[0]
            authors = [
                f"{a.get('given', '')} {a.get('family', '')}".strip()
                for a in msg.get("author", [])[:10]
            ]
            venue = (msg.get("container-title") or [None])[0]
            year = None
            issued = msg.get("issued", {}).get("date-parts", [])
            if issued and issued[0]:
                year = issued[0][0]
            upstream_url = msg.get("URL")
            try:
                safe_url = validate_safe_http_url(upstream_url, field_name="source_url") or f"https://doi.org/{doi}"
            except ProblemDetailException:
                safe_url = f"https://doi.org/{doi}"
            return {
                "doi": doi,
                "title": title,
                "authors": authors,
                "venue": venue,
                "published_year": year,
                "source_url": safe_url,
            }
    except ProblemDetailException:
        raise
    except Exception as exc:
        raise ProblemDetailException(502, "Upstream Error", "Failed to query Crossref metadata service.") from exc


def _linked_scopes_map(db: Session, user_id: UUID, paper_ids: list[UUID]) -> dict[UUID, list[LinkedScopeOut]]:
    if not paper_ids:
        return {}
    proj_ids = set(db.execute(select(ProjectMember.project_id).where(ProjectMember.user_id == user_id)).scalars().all())
    ws_ids = set(db.execute(select(WorkspaceMember.workspace_id).where(WorkspaceMember.user_id == user_id)).scalars().all())
    ws_ids.update(db.execute(select(Workspace.id).where(Workspace.owner_id == user_id)).scalars().all())

    entries = db.execute(select(LibraryEntry).where(LibraryEntry.paper_id.in_(paper_ids))).scalars().all()
    out: dict[UUID, list[LinkedScopeOut]] = {}
    for e in entries:
        if e.scope_type == "personal" and e.owner_user_id == user_id:
            out.setdefault(e.paper_id, []).append(LinkedScopeOut(scope_type="personal", target_id=None))
        elif e.scope_type == "workspace" and e.workspace_id in ws_ids:
            out.setdefault(e.paper_id, []).append(LinkedScopeOut(scope_type="workspace", target_id=e.workspace_id))
        elif e.scope_type == "project" and e.project_id in proj_ids:
            out.setdefault(e.paper_id, []).append(LinkedScopeOut(scope_type="project", target_id=e.project_id))
    return out


def _record_audit(
    db: Session,
    actor_id: UUID,
    action: str,
    target_type: str,
    target_id: UUID,
    entry: LibraryEntry,
    metadata: dict | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            workspace_id=entry.workspace_id,
            project_id=entry.project_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            metadata_json=metadata or {},
        )
    )


def _entry_access(db: Session, entry: LibraryEntry, user_id: UUID) -> tuple[bool, bool, bool, bool, bool]:
    """Return (can_view, can_edit, can_delete, can_manage_access, can_request_edit)."""
    ws_role = get_workspace_role(db, entry.workspace_id, user_id) if entry.workspace_id else None
    proj_role = get_project_role(db, entry.project_id, user_id) if entry.project_id else None

    if entry.scope_type == "personal":
        can_view = entry.owner_user_id == user_id
        can_edit = can_view
        can_delete = can_view
        return can_view, can_edit, can_delete, False, False

    if entry.scope_type == "workspace":
        can_view = ws_role is not None
    else:
        can_view = proj_role is not None

    if not can_view:
        return False, False, False, False, False

    is_owner = entry.added_by == user_id
    has_grant = (
        db.execute(
            select(LibraryEntryPermission.id).where(
                LibraryEntryPermission.library_entry_id == entry.id,
                LibraryEntryPermission.user_id == user_id,
                LibraryEntryPermission.revoked_at.is_(None),
            )
        ).scalar_one_or_none()
        is not None
    )
    can_edit = is_owner or has_grant
    is_manager = (entry.scope_type == "project" and proj_role == "lead") or (
        entry.scope_type == "workspace" and ws_role in ("owner", "admin")
    )
    can_delete = can_edit or is_manager
    can_manage_access = is_owner
    can_request_edit = not can_edit
    return can_view, can_edit, can_delete, can_manage_access, can_request_edit


def _scope_label(db: Session, entry: LibraryEntry) -> str:
    if entry.scope_type == "personal":
        return "Thư viện cá nhân"
    if entry.scope_type == "workspace" and entry.workspace_id:
        ws = db.get(Workspace, entry.workspace_id)
        return f"Thư viện nhóm · {ws.name}" if ws else "Thư viện nhóm"
    if entry.project_id:
        proj = db.get(Project, entry.project_id)
        return f"Thư viện đề tài · {proj.title}" if proj else "Thư viện đề tài"
    return "Thư viện đề tài"


def _to_entry_out(
    db: Session,
    user_id: UUID,
    entry: LibraryEntry,
    paper: Paper,
    matrix: LiteratureMatrixRow | None,
    linked_scopes: list[LinkedScopeOut] | None = None,
) -> LibraryEntryOut:
    _, can_edit, can_delete, can_manage_access, can_request_edit = _entry_access(db, entry, user_id)
    added_by_user = db.get(User, entry.added_by)

    my_req_row = None
    if entry.scope_type != "personal" and not can_edit:
        my_req_row = db.execute(
            select(LibraryEditRequest)
            .where(
                LibraryEditRequest.library_entry_id == entry.id,
                LibraryEditRequest.requester_id == user_id,
            )
            .order_by(LibraryEditRequest.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()

    editors: list[EntryEditorOut] = []
    if can_manage_access:
        perm_rows = db.execute(
            select(LibraryEntryPermission, User)
            .join(User, User.id == LibraryEntryPermission.user_id)
            .where(
                LibraryEntryPermission.library_entry_id == entry.id,
                LibraryEntryPermission.revoked_at.is_(None),
            )
            .order_by(LibraryEntryPermission.created_at.asc())
        ).all()
        editors = [
            EntryEditorOut(user_id=u.id, full_name=u.full_name, granted_at=perm.created_at)
            for perm, u in perm_rows
        ]

    can_see_private_notes = (entry.scope_type == "personal" and entry.owner_user_id == user_id) or entry.added_by == user_id
    return LibraryEntryOut(
        id=entry.id,
        scope_type=entry.scope_type,
        workspace_id=entry.workspace_id,
        project_id=entry.project_id,
        paper_id=paper.id,
        added_by=entry.added_by,
        added_by_name=added_by_user.full_name if added_by_user else None,
        doi=paper.doi,
        title=paper.title,
        authors=paper.authors,
        venue=paper.venue,
        published_year=paper.published_year,
        reading_status=entry.reading_status,
        assigned_to=entry.assigned_to,
        tags=entry.tags,
        is_pinned=entry.is_pinned,
        private_notes=entry.private_notes if can_see_private_notes else None,
        research_gap=matrix.research_gap if matrix else None,
        methodology=matrix.methodology if matrix else None,
        dataset_used=matrix.dataset_used if matrix else None,
        key_findings=matrix.key_findings if matrix else None,
        linked_scopes=linked_scopes or [],
        can_edit=can_edit,
        can_delete=can_delete,
        can_manage_access=can_manage_access,
        can_request_edit=can_request_edit,
        my_edit_request=(
            EditRequestSummaryOut(
                id=my_req_row.id,
                status=my_req_row.status,
                reason=my_req_row.reason,
                created_at=my_req_row.created_at,
            )
            if my_req_row and my_req_row.status == "pending"
            else None
        ),
        editors=editors,
    )


def _list_scoped_entries(
    db: Session,
    user_id: UUID,
    scope_type: Literal["personal", "workspace", "project"],
    target_id: UUID | None,
) -> list[LibraryEntryOut]:
    stmt = (
        select(LibraryEntry, Paper, LiteratureMatrixRow)
        .join(Paper, Paper.id == LibraryEntry.paper_id)
        .outerjoin(LiteratureMatrixRow, LiteratureMatrixRow.library_entry_id == LibraryEntry.id)
    )
    if scope_type == "personal":
        stmt = stmt.where(LibraryEntry.scope_type == "personal", LibraryEntry.owner_user_id == user_id)
    elif scope_type == "workspace":
        stmt = stmt.where(LibraryEntry.scope_type == "workspace", LibraryEntry.workspace_id == target_id)
    else:
        stmt = stmt.where(
            or_(LibraryEntry.scope_type == "project", LibraryEntry.scope_type.is_(None)),
            LibraryEntry.project_id == target_id,
        )
    rows = db.execute(stmt.order_by(LibraryEntry.is_pinned.desc(), LibraryEntry.created_at.desc())).all()
    linked_map = _linked_scopes_map(db, user_id, [p.id for _, p, _ in rows])
    return [_to_entry_out(db, user_id, e, p, m, linked_map.get(p.id, [])) for e, p, m in rows]


def _find_existing_entry(
    db: Session,
    user_id: UUID,
    scope_type: Literal["personal", "workspace", "project"],
    target_id: UUID | None,
    paper_id: UUID,
) -> LibraryEntry | None:
    if scope_type == "personal":
        stmt = select(LibraryEntry).where(
            LibraryEntry.scope_type == "personal",
            LibraryEntry.owner_user_id == user_id,
            LibraryEntry.paper_id == paper_id,
        )
    elif scope_type == "workspace":
        stmt = select(LibraryEntry).where(
            LibraryEntry.scope_type == "workspace",
            LibraryEntry.workspace_id == target_id,
            LibraryEntry.paper_id == paper_id,
        )
    else:
        stmt = select(LibraryEntry).where(
            LibraryEntry.project_id == target_id,
            LibraryEntry.paper_id == paper_id,
        )
    return db.execute(stmt).scalar_one_or_none()


def _create_scoped_entry(
    db: Session,
    user_id: UUID,
    scope_type: Literal["personal", "workspace", "project"],
    target_id: UUID | None,
    body: PaperCreateIn,
) -> LibraryEntryOut:
    clean_doi = validate_doi(body.doi) if body.doi and body.doi.strip() else None
    safe_source_url = validate_safe_http_url(body.source_url, field_name="source_url")
    paper = db.execute(select(Paper).where(Paper.doi == clean_doi)).scalar_one_or_none() if clean_doi else None
    if paper is None:
        paper = Paper(
            doi=clean_doi,
            title=body.title,
            authors=body.authors,
            venue=body.venue,
            published_year=body.published_year,
            abstract=body.abstract,
            source_url=safe_source_url,
        )
        db.add(paper)
        db.flush()

    if _find_existing_entry(db, user_id, scope_type, target_id, paper.id) is not None:
        raise ProblemDetailException(409, "Already in Library", "This paper is already in the target library.")

    entry = LibraryEntry(
        scope_type=scope_type,
        owner_user_id=user_id if scope_type == "personal" else None,
        workspace_id=target_id if scope_type == "workspace" else None,
        project_id=target_id if scope_type == "project" else None,
        paper_id=paper.id,
        added_by=user_id,
        tags=body.tags,
        is_pinned=body.is_pinned,
    )
    db.add(entry)
    db.flush()
    matrix = LiteratureMatrixRow(
        library_entry_id=entry.id,
        project_id=target_id if scope_type == "project" else None,
        updated_by=user_id,
    )
    db.add(matrix)
    db.commit()
    db.refresh(entry)
    linked_map = _linked_scopes_map(db, user_id, [paper.id])
    return _to_entry_out(db, user_id, entry, paper, matrix, linked_map.get(paper.id, []))


def _update_scoped_matrix(
    db: Session,
    user_id: UUID,
    entry: LibraryEntry,
    body: MatrixUpdateIn,
) -> LibraryEntryOut:
    _, can_edit, _, _, _ = _entry_access(db, entry, user_id)
    if not can_edit:
        raise ProblemDetailException(403, "Forbidden", "You do not have edit permission for this library entry.")

    if body.reading_status is not None:
        entry.reading_status = body.reading_status
    if "assigned_to" in body.model_fields_set:
        entry.assigned_to = body.assigned_to
    if body.is_pinned is not None:
        entry.is_pinned = body.is_pinned
    if "private_notes" in body.model_fields_set:
        entry.private_notes = body.private_notes

    matrix = db.execute(select(LiteratureMatrixRow).where(LiteratureMatrixRow.library_entry_id == entry.id)).scalar_one_or_none()
    if matrix is None:
        matrix = LiteratureMatrixRow(library_entry_id=entry.id, project_id=entry.project_id, updated_by=user_id)
        db.add(matrix)

    if body.research_gap is not None:
        matrix.research_gap = body.research_gap
    if body.methodology is not None:
        matrix.methodology = body.methodology
    if body.dataset_used is not None:
        matrix.dataset_used = body.dataset_used
    if body.key_findings is not None:
        matrix.key_findings = body.key_findings
    matrix.updated_by = user_id

    _record_audit(db, user_id, "library_entry.edited", "library_entry", entry.id, entry)
    db.commit()
    paper = db.get(Paper, entry.paper_id)
    assert paper is not None
    linked_map = _linked_scopes_map(db, user_id, [paper.id])
    return _to_entry_out(db, user_id, entry, paper, matrix, linked_map.get(paper.id, []))


@router.post("/library/lookup-doi")
async def lookup_doi_personal(
    body: DoiLookupIn,
    _user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    return await _crossref_lookup(body.doi)


@router.post("/projects/{project_id}/library/lookup-doi")
async def lookup_doi_metadata(
    project_id: UUID,
    body: DoiLookupIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    require_project_role(db, project_id, user.user_id)
    return await _crossref_lookup(body.doi)


@router.get("/library/personal", response_model=list[LibraryEntryOut])
def list_personal_library(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[LibraryEntryOut]:
    return _list_scoped_entries(db, user.user_id, "personal", None)


@router.post("/library/personal", response_model=LibraryEntryOut, status_code=201)
def add_paper_to_personal_library(
    body: PaperCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    return _create_scoped_entry(db, user.user_id, "personal", None, body)


@router.patch("/library/personal/{entry_id}/matrix", response_model=LibraryEntryOut)
def update_personal_library_matrix(
    entry_id: UUID,
    body: MatrixUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    entry = db.get(LibraryEntry, entry_id)
    if entry is None or entry.scope_type != "personal" or entry.owner_user_id != user.user_id:
        raise ProblemDetailException(404, "Not Found", "Personal library entry not found.")
    return _update_scoped_matrix(db, user.user_id, entry, body)


@router.get("/workspaces/{workspace_id}/library", response_model=list[LibraryEntryOut])
def list_workspace_library(
    workspace_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[LibraryEntryOut]:
    require_workspace_role(db, workspace_id, user.user_id)
    return _list_scoped_entries(db, user.user_id, "workspace", workspace_id)


@router.post("/workspaces/{workspace_id}/library", response_model=LibraryEntryOut, status_code=201)
def add_paper_to_workspace_library(
    workspace_id: UUID,
    body: PaperCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    require_workspace_role(db, workspace_id, user.user_id, allowed_roles=("owner", "admin", "lead", "member"))
    return _create_scoped_entry(db, user.user_id, "workspace", workspace_id, body)


@router.patch("/workspaces/{workspace_id}/library/{entry_id}/matrix", response_model=LibraryEntryOut)
def update_workspace_library_matrix(
    workspace_id: UUID,
    entry_id: UUID,
    body: MatrixUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    require_workspace_role(db, workspace_id, user.user_id)
    entry = db.get(LibraryEntry, entry_id)
    if entry is None or entry.scope_type != "workspace" or entry.workspace_id != workspace_id:
        raise ProblemDetailException(404, "Not Found", "Workspace library entry not found.")
    return _update_scoped_matrix(db, user.user_id, entry, body)


@router.get("/projects/{project_id}/library", response_model=list[LibraryEntryOut])
def list_project_library(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[LibraryEntryOut]:
    require_project_role(db, project_id, user.user_id)
    return _list_scoped_entries(db, user.user_id, "project", project_id)


@router.post("/projects/{project_id}/library", response_model=LibraryEntryOut, status_code=201)
def add_paper_to_library(
    project_id: UUID,
    body: PaperCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    return _create_scoped_entry(db, user.user_id, "project", project_id, body)


@router.patch("/projects/{project_id}/library/{entry_id}/matrix", response_model=LibraryEntryOut)
def update_library_matrix(
    project_id: UUID,
    entry_id: UUID,
    body: MatrixUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    require_project_role(db, project_id, user.user_id)
    entry = db.get(LibraryEntry, entry_id)
    if entry is None or entry.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    return _update_scoped_matrix(db, user.user_id, entry, body)


@router.post("/library/entries/{entry_id}/copy", response_model=LibraryEntryOut, status_code=201)
def copy_library_entry(
    entry_id: UUID,
    body: CopyLibraryEntryIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    source = db.get(LibraryEntry, entry_id)
    if source is None:
        raise ProblemDetailException(404, "Not Found", "Source library entry not found.")

    # Verify read access on source
    if source.scope_type == "personal":
        if source.owner_user_id != user.user_id:
            raise ProblemDetailException(403, "Forbidden", "You do not have access to this personal library entry.")
    elif source.scope_type == "workspace":
        if source.workspace_id is None or get_workspace_role(db, source.workspace_id, user.user_id) is None:
            raise ProblemDetailException(403, "Forbidden", "You do not have access to this workspace library.")
    else:
        if source.project_id is None or get_project_role(db, source.project_id, user.user_id) is None:
            raise ProblemDetailException(403, "Forbidden", "You do not have access to this project library.")

    # Verify write access on target
    if body.target_scope == "workspace":
        if body.target_id is None:
            raise ProblemDetailException(400, "Bad Request", "target_id is required for workspace scope.")
        require_workspace_role(db, body.target_id, user.user_id, allowed_roles=("owner", "admin", "lead", "member"))
    elif body.target_scope == "project":
        if body.target_id is None:
            raise ProblemDetailException(400, "Bad Request", "target_id is required for project scope.")
        require_project_role(db, body.target_id, user.user_id, allowed_roles=("lead", "member"))

    if _find_existing_entry(db, user.user_id, body.target_scope, body.target_id, source.paper_id) is not None:
        raise ProblemDetailException(409, "Already in Library", "This paper is already saved in the target library.")

    new_entry = LibraryEntry(
        scope_type=body.target_scope,
        owner_user_id=user.user_id if body.target_scope == "personal" else None,
        workspace_id=body.target_id if body.target_scope == "workspace" else None,
        project_id=body.target_id if body.target_scope == "project" else None,
        paper_id=source.paper_id,
        added_by=user.user_id,
        tags=list(source.tags or []),
    )
    db.add(new_entry)
    db.flush()
    matrix = LiteratureMatrixRow(
        library_entry_id=new_entry.id,
        project_id=body.target_id if body.target_scope == "project" else None,
        updated_by=user.user_id,
    )
    db.add(matrix)
    db.commit()
    db.refresh(new_entry)
    paper = db.get(Paper, new_entry.paper_id)
    assert paper is not None
    linked_map = _linked_scopes_map(db, user.user_id, [paper.id])
    return _to_entry_out(db, user.user_id, new_entry, paper, matrix, linked_map.get(paper.id, []))


@router.get("/library/entries/{entry_id}", response_model=LibraryEntryOut)
def get_library_entry_detail(
    entry_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    entry = db.get(LibraryEntry, entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    can_view, *_ = _entry_access(db, entry, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this library entry.")
    paper = db.get(Paper, entry.paper_id)
    assert paper is not None
    matrix = db.execute(select(LiteratureMatrixRow).where(LiteratureMatrixRow.library_entry_id == entry.id)).scalar_one_or_none()
    linked_map = _linked_scopes_map(db, user.user_id, [paper.id])
    return _to_entry_out(db, user.user_id, entry, paper, matrix, linked_map.get(paper.id, []))


@router.delete("/library/entries/{entry_id}", status_code=204)
def delete_library_entry(
    entry_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    entry = db.get(LibraryEntry, entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    can_view, _, can_delete, _, _ = _entry_access(db, entry, user.user_id)
    if not can_view or not can_delete:
        raise ProblemDetailException(403, "Forbidden", "You do not have permission to remove this entry from the library.")

    _record_audit(
        db,
        user.user_id,
        "library_entry.deleted",
        "library_entry",
        entry.id,
        entry,
        {"scope_type": entry.scope_type, "paper_id": str(entry.paper_id)},
    )
    db.execute(delete(LiteratureMatrixRow).where(LiteratureMatrixRow.library_entry_id == entry.id))
    db.execute(delete(LibraryEntryPermission).where(LibraryEntryPermission.library_entry_id == entry.id))
    db.execute(delete(LibraryEditRequest).where(LibraryEditRequest.library_entry_id == entry.id))
    db.delete(entry)
    db.commit()
    return Response(status_code=204)


def _to_edit_request_detail(db: Session, req: LibraryEditRequest, user_id: UUID) -> EditRequestDetailOut:
    entry = db.get(LibraryEntry, req.library_entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    paper = db.get(Paper, entry.paper_id)
    requester = db.get(User, req.requester_id)
    owner = db.get(User, req.owner_id)
    return EditRequestDetailOut(
        id=req.id,
        library_entry_id=req.library_entry_id,
        paper_title=paper.title if paper else "Tài liệu nghiên cứu",
        scope_type=entry.scope_type,
        scope_label=_scope_label(db, entry),
        workspace_id=entry.workspace_id,
        project_id=entry.project_id,
        requester_id=req.requester_id,
        requester_name=requester.full_name if requester else "Thành viên",
        owner_id=req.owner_id,
        owner_name=owner.full_name if owner else "Người đăng",
        reason=req.reason,
        status=req.status,
        created_at=req.created_at,
        decided_at=req.decided_at,
        can_decide=(req.status == "pending" and entry.added_by == user_id),
        can_cancel=(req.status == "pending" and req.requester_id == user_id),
        warning_includes_delete=True,
    )


@router.post("/library/entries/{entry_id}/edit-requests", response_model=EditRequestDetailOut, status_code=201)
def create_edit_request(
    entry_id: UUID,
    body: EditRequestCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> EditRequestDetailOut:
    entry = db.get(LibraryEntry, entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    can_view, can_edit, _, _, can_request_edit = _entry_access(db, entry, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this library entry.")
    if can_edit or not can_request_edit:
        raise ProblemDetailException(409, "Already Editable", "You already have edit access or this library is personal.")

    existing = db.execute(
        select(LibraryEditRequest).where(
            LibraryEditRequest.library_entry_id == entry.id,
            LibraryEditRequest.requester_id == user.user_id,
            LibraryEditRequest.status == "pending",
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise ProblemDetailException(409, "Request Exists", "An edit access request is already pending.")

    clean_reason = body.reason.strip() if body.reason else None
    req = LibraryEditRequest(
        library_entry_id=entry.id,
        requester_id=user.user_id,
        owner_id=entry.added_by,
        reason=clean_reason or None,
        status="pending",
    )
    db.add(req)
    db.flush()

    paper = db.get(Paper, entry.paper_id)
    requester = db.get(User, user.user_id)
    requester_name = requester.full_name if requester else "Một thành viên"
    paper_title = paper.title if paper else "Tài liệu nghiên cứu"

    db.add(
        Notification(
            user_id=entry.added_by,
            project_id=entry.project_id,
            category="inbox_action",
            event_type="library_edit_requested",
            title=f"{requester_name} xin quyền chỉnh sửa tài liệu “{paper_title}”",
            body=clean_reason or f"Phạm vi: {_scope_label(db, entry)}",
            target_type="library_edit_request",
            target_id=req.id,
        )
    )
    _record_audit(
        db,
        user.user_id,
        "library_edit.requested",
        "library_edit_request",
        req.id,
        entry,
        {"reason": clean_reason},
    )
    db.commit()
    db.refresh(req)
    return _to_edit_request_detail(db, req, user.user_id)


@router.get("/library/edit-requests/{request_id}", response_model=EditRequestDetailOut)
def get_edit_request_detail(
    request_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> EditRequestDetailOut:
    req = db.get(LibraryEditRequest, request_id)
    if req is None:
        raise ProblemDetailException(404, "Not Found", "Edit request not found.")
    entry = db.get(LibraryEntry, req.library_entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    if user.user_id not in (req.requester_id, req.owner_id, entry.added_by):
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this edit request.")
    return _to_edit_request_detail(db, req, user.user_id)


@router.post("/library/edit-requests/{request_id}/cancel", response_model=EditRequestDetailOut)
def cancel_edit_request(
    request_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> EditRequestDetailOut:
    req = db.get(LibraryEditRequest, request_id)
    if req is None:
        raise ProblemDetailException(404, "Not Found", "Edit request not found.")
    if req.requester_id != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the requester can cancel this request.")
    if req.status != "pending":
        raise ProblemDetailException(409, "Invalid State", "Only pending requests can be cancelled.")

    entry = db.get(LibraryEntry, req.library_entry_id)
    assert entry is not None
    now = datetime.now(timezone.utc)
    req.status = "cancelled"
    req.decided_by = user.user_id
    req.decided_at = now
    req.updated_at = now

    notifs = db.execute(
        select(Notification).where(
            Notification.target_type == "library_edit_request",
            Notification.target_id == req.id,
            Notification.resolved_at.is_(None),
        )
    ).scalars().all()
    for n in notifs:
        n.resolved_at = now

    _record_audit(db, user.user_id, "library_edit.cancelled", "library_edit_request", req.id, entry)
    db.commit()
    db.refresh(req)
    return _to_edit_request_detail(db, req, user.user_id)


@router.post("/library/edit-requests/{request_id}/approve", response_model=EditRequestDetailOut)
def approve_edit_request(
    request_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> EditRequestDetailOut:
    req = db.get(LibraryEditRequest, request_id)
    if req is None:
        raise ProblemDetailException(404, "Not Found", "Edit request not found.")
    entry = db.get(LibraryEntry, req.library_entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    if entry.added_by != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the document uploader can approve edit access.")
    if req.status != "pending":
        raise ProblemDetailException(409, "Invalid State", "Only pending requests can be approved.")

    now = datetime.now(timezone.utc)
    existing_perm = db.execute(
        select(LibraryEntryPermission).where(
            LibraryEntryPermission.library_entry_id == entry.id,
            LibraryEntryPermission.user_id == req.requester_id,
            LibraryEntryPermission.revoked_at.is_(None),
        )
    ).scalar_one_or_none()
    if existing_perm is None:
        db.add(
            LibraryEntryPermission(
                library_entry_id=entry.id,
                user_id=req.requester_id,
                granted_by=user.user_id,
                permission="edit",
            )
        )

    req.status = "approved"
    req.decided_by = user.user_id
    req.decided_at = now
    req.updated_at = now

    notifs = db.execute(
        select(Notification).where(
            Notification.target_type == "library_edit_request",
            Notification.target_id == req.id,
            Notification.resolved_at.is_(None),
        )
    ).scalars().all()
    for n in notifs:
        if n.read_at is None:
            n.read_at = now
        n.resolved_at = now

    paper = db.get(Paper, entry.paper_id)
    paper_title = paper.title if paper else "Tài liệu nghiên cứu"
    db.add(
        Notification(
            user_id=req.requester_id,
            project_id=entry.project_id,
            category="update",
            event_type="library_edit_approved",
            title=f"Đã cấp quyền chỉnh sửa tài liệu “{paper_title}”",
            body=f"Bạn đã có thể chỉnh sửa và xóa tài liệu này trong phạm vi {_scope_label(db, entry)}.",
            target_type="library_entry",
            target_id=entry.id,
        )
    )
    _record_audit(
        db,
        user.user_id,
        "library_edit.granted",
        "library_entry",
        entry.id,
        entry,
        {"granted_to": str(req.requester_id), "request_id": str(req.id)},
    )
    db.commit()
    db.refresh(req)
    return _to_edit_request_detail(db, req, user.user_id)


@router.post("/library/edit-requests/{request_id}/reject", response_model=EditRequestDetailOut)
def reject_edit_request(
    request_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> EditRequestDetailOut:
    req = db.get(LibraryEditRequest, request_id)
    if req is None:
        raise ProblemDetailException(404, "Not Found", "Edit request not found.")
    entry = db.get(LibraryEntry, req.library_entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    if entry.added_by != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the document uploader can reject edit access.")
    if req.status != "pending":
        raise ProblemDetailException(409, "Invalid State", "Only pending requests can be rejected.")

    now = datetime.now(timezone.utc)
    req.status = "rejected"
    req.decided_by = user.user_id
    req.decided_at = now
    req.updated_at = now

    notifs = db.execute(
        select(Notification).where(
            Notification.target_type == "library_edit_request",
            Notification.target_id == req.id,
            Notification.resolved_at.is_(None),
        )
    ).scalars().all()
    for n in notifs:
        if n.read_at is None:
            n.read_at = now
        n.resolved_at = now

    paper = db.get(Paper, entry.paper_id)
    paper_title = paper.title if paper else "Tài liệu nghiên cứu"
    db.add(
        Notification(
            user_id=req.requester_id,
            project_id=entry.project_id,
            category="update",
            event_type="library_edit_rejected",
            title=f"Yêu cầu chỉnh sửa tài liệu “{paper_title}” chưa được chấp thuận",
            body=f"Phạm vi: {_scope_label(db, entry)}",
            target_type="library_entry",
            target_id=entry.id,
        )
    )
    _record_audit(
        db,
        user.user_id,
        "library_edit.rejected",
        "library_edit_request",
        req.id,
        entry,
        {"requester_id": str(req.requester_id)},
    )
    db.commit()
    db.refresh(req)
    return _to_edit_request_detail(db, req, user.user_id)


@router.delete("/library/entries/{entry_id}/permissions/{target_user_id}", status_code=204)
def revoke_edit_permission(
    entry_id: UUID,
    target_user_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    entry = db.get(LibraryEntry, entry_id)
    if entry is None:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")
    if entry.added_by != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the document uploader can revoke edit access.")

    perm = db.execute(
        select(LibraryEntryPermission).where(
            LibraryEntryPermission.library_entry_id == entry.id,
            LibraryEntryPermission.user_id == target_user_id,
            LibraryEntryPermission.revoked_at.is_(None),
        )
    ).scalar_one_or_none()
    if perm is None:
        raise ProblemDetailException(404, "Not Found", "Active edit permission not found.")

    now = datetime.now(timezone.utc)
    perm.revoked_at = now
    perm.revoked_by = user.user_id

    paper = db.get(Paper, entry.paper_id)
    paper_title = paper.title if paper else "Tài liệu nghiên cứu"
    db.add(
        Notification(
            user_id=target_user_id,
            project_id=entry.project_id,
            category="update",
            event_type="library_edit_revoked",
            title=f"Quyền chỉnh sửa tài liệu “{paper_title}” đã được thu hồi",
            body=f"Phạm vi: {_scope_label(db, entry)}",
            target_type="library_entry",
            target_id=entry.id,
        )
    )
    _record_audit(
        db,
        user.user_id,
        "library_edit.revoked",
        "library_entry",
        entry.id,
        entry,
        {"revoked_user": str(target_user_id)},
    )
    db.commit()
    return Response(status_code=204)


@router.get("/projects/{project_id}/library/export.csv")
def export_library_matrix_csv(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    entries = list_project_library(project_id, user, db)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["DOI", "Title", "Year", "Venue", "Status", "Methodology", "Dataset", "Research Gap", "Key Findings"])
    for e in entries:
        writer.writerow(
            [
                sanitize_csv_cell(e.doi or ""),
                sanitize_csv_cell(e.title),
                sanitize_csv_cell(e.published_year or ""),
                sanitize_csv_cell(e.venue or ""),
                sanitize_csv_cell(e.reading_status),
                sanitize_csv_cell(e.methodology or ""),
                sanitize_csv_cell(e.dataset_used or ""),
                sanitize_csv_cell(e.research_gap or ""),
                sanitize_csv_cell(e.key_findings or ""),
            ]
        )
    content = "\ufeff" + buf.getvalue()
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=literature_matrix.csv",
            "X-Content-Type-Options": "nosniff",
        },
    )
