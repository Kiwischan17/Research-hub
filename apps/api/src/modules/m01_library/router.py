import csv
import io
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session, get_project_role, get_workspace_role, require_project_role, require_workspace_role
from modules.m00_core.models import ProjectMember, Workspace, WorkspaceMember
from modules.m01_library.models import LibraryEntry, LiteratureMatrixRow, Paper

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


class MatrixUpdateIn(BaseModel):
    reading_status: Literal["unread", "reading", "synthesized"] | None = None
    assigned_to: UUID | None = None
    research_gap: str | None = None
    methodology: str | None = None
    dataset_used: str | None = None
    key_findings: str | None = None
    private_notes: str | None = None


class LinkedScopeOut(BaseModel):
    scope_type: Literal["personal", "workspace", "project"]
    target_id: UUID | None = None


class LibraryEntryOut(BaseModel):
    id: UUID
    scope_type: str = "project"
    workspace_id: UUID | None = None
    project_id: UUID | None = None
    paper_id: UUID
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


class CopyLibraryEntryIn(BaseModel):
    target_scope: Literal["personal", "workspace", "project"]
    target_id: UUID | None = None


async def _crossref_lookup(raw_doi: str) -> dict:
    doi = raw_doi.strip().removeprefix("https://doi.org/").removeprefix("http://doi.org/")
    url = f"https://api.crossref.org/works/{doi}"
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, headers={"User-Agent": "ResearchOS/0.1 (mailto:researchos@local)"})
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
            return {
                "doi": doi,
                "title": title,
                "authors": authors,
                "venue": venue,
                "published_year": year,
                "source_url": msg.get("URL") or f"https://doi.org/{doi}",
            }
    except ProblemDetailException:
        raise
    except Exception as exc:
        raise ProblemDetailException(502, "Upstream Error", f"Failed to query Crossref: {exc}") from exc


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


def _to_entry_out(
    entry: LibraryEntry,
    paper: Paper,
    matrix: LiteratureMatrixRow | None,
    linked_scopes: list[LinkedScopeOut] | None = None,
) -> LibraryEntryOut:
    return LibraryEntryOut(
        id=entry.id,
        scope_type=entry.scope_type,
        workspace_id=entry.workspace_id,
        project_id=entry.project_id,
        paper_id=paper.id,
        doi=paper.doi,
        title=paper.title,
        authors=paper.authors,
        venue=paper.venue,
        published_year=paper.published_year,
        reading_status=entry.reading_status,
        assigned_to=entry.assigned_to,
        tags=entry.tags,
        is_pinned=entry.is_pinned,
        private_notes=entry.private_notes,
        research_gap=matrix.research_gap if matrix else None,
        methodology=matrix.methodology if matrix else None,
        dataset_used=matrix.dataset_used if matrix else None,
        key_findings=matrix.key_findings if matrix else None,
        linked_scopes=linked_scopes or [],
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
    return [_to_entry_out(e, p, m, linked_map.get(p.id, [])) for e, p, m in rows]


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
    clean_doi = body.doi.strip() if body.doi else None
    paper = db.execute(select(Paper).where(Paper.doi == clean_doi)).scalar_one_or_none() if clean_doi else None
    if paper is None:
        paper = Paper(
            doi=clean_doi,
            title=body.title,
            authors=body.authors,
            venue=body.venue,
            published_year=body.published_year,
            abstract=body.abstract,
            source_url=body.source_url,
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
    return _to_entry_out(entry, paper, matrix, linked_map.get(paper.id, []))


def _update_scoped_matrix(
    db: Session,
    user_id: UUID,
    entry: LibraryEntry,
    body: MatrixUpdateIn,
) -> LibraryEntryOut:
    if body.reading_status is not None:
        entry.reading_status = body.reading_status
    if body.assigned_to is not None:
        entry.assigned_to = body.assigned_to
    if body.private_notes is not None:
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

    db.commit()
    paper = db.get(Paper, entry.paper_id)
    assert paper is not None
    linked_map = _linked_scopes_map(db, user_id, [paper.id])
    return _to_entry_out(entry, paper, matrix, linked_map.get(paper.id, []))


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
    require_workspace_role(db, workspace_id, user.user_id, allowed_roles=("owner", "admin", "lead", "member"))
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
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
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
    return _to_entry_out(new_entry, paper, matrix, linked_map.get(paper.id, []))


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
        writer.writerow([e.doi or "", e.title, e.published_year or "", e.venue or "", e.reading_status, e.methodology or "", e.dataset_used or "", e.research_gap or "", e.key_findings or ""])
    content = "\ufeff" + buf.getvalue()
    return Response(content=content, media_type="text/csv; charset=utf-8", headers={"Content-Disposition": "attachment; filename=literature_matrix.csv"})
