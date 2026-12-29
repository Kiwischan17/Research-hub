from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from core.config import get_settings
from core.errors import ProblemDetailException
from integrations.adapters import (
    DRIVE_FILE_SCOPE,
    GoogleDriveAdapter,
    SupabaseStorageAdapter,
    encrypt_secret,
)
from core.security import (
    AuthenticatedUser,
    can_view_resource,
    get_current_user,
    get_db_session,
    get_project_role,
    get_workspace_role,
    require_project_role,
    require_workspace_role,
)
from modules.m00_core.models import AuditLog, Project, User, Workspace
from modules.m02_workspace.federated_service import (
    active_link_count,
    get_or_build_storage_status,
    grant_resource_permission,
    resolve_resource_access,
)
from modules.m02_workspace.models import (
    Comment,
    DecisionRecord,
    OAuthConnection,
    ResearchBriefing,
    ResearchIssue,
    Resource,
    ResourceFolder,
    ResourceLink,
    ResourcePermission,
    ResourceVersion,
    ReviewRequest,
    StorageConfig,
    Thread,
)

router = APIRouter(tags=["M02 Research Workspace"])


class ResourceCreate(BaseModel):
    kind: Literal["resource", "result"] = "resource"
    resource_type: Literal["notebook", "code", "dataset", "pdf", "doc", "sheet", "slide", "image", "link", "other"] = "notebook"
    title: str = Field(min_length=2, max_length=200)
    description: str | None = None
    folder_id: UUID | None = None
    storage_provider: Literal["researchos", "gdrive", "github", "colab", "other"] = "researchos"
    mime_type: str | None = None
    external_provider: Literal["github", "gdrive", "colab", "other"] | None = None
    external_url: str | None = None
    external_file_id: str | None = None
    share_scope: Literal["private", "restricted", "project", "workspace", "lead_only", "shared_with_supervisor"] = "project"
    is_pinned: bool = False
    initial_version_label: str = "v1.0"
    submission_state: Literal["draft", "submitted", "in_review", "changes_requested", "approved"] = "draft"
    parsed_preview: dict | None = None


class ResourceOut(BaseModel):
    id: UUID
    scope_type: str = "project"
    workspace_id: UUID | None = None
    project_id: UUID | None = None
    folder_id: UUID | None = None
    kind: str
    resource_type: str
    title: str
    description: str | None = None
    storage_provider: str = "researchos"
    storage_owner_id: UUID | None = None
    mime_type: str | None = None
    availability_status: str = "available"
    external_provider: str | None = None
    external_url: str | None = None
    external_file_id: str | None = None
    share_scope: str
    is_pinned: bool
    current_version_id: UUID | None = None
    created_by: UUID | None = None
    can_edit: bool = False
    can_delete: bool = False
    can_share: bool = False
    is_shared_with_me: bool = False
    active_link_count: int = 0


class ResourceShareUpdate(BaseModel):
    share_scope: Literal["private", "restricted", "project", "workspace", "lead_only", "shared_with_supervisor"] | None = None
    is_pinned: bool | None = None
    folder_id: UUID | None = None


class ResourceFolderCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    parent_id: UUID | None = None


class ResourceFolderOut(BaseModel):
    id: UUID
    scope_type: str = "project"
    project_id: UUID | None = None
    parent_id: UUID | None = None
    name: str
    created_at: datetime


class ResourceLinkCreateIn(BaseModel):
    source_type: Literal["task", "review_request", "research_issue", "calendar_event", "library_entry"]
    source_id: UUID
    target_id: UUID
    relation: Literal["input", "deliverable", "attachment", "reference"] = "attachment"


class ResourceLinkOut(BaseModel):
    id: UUID
    project_id: UUID
    source_type: str
    source_id: UUID
    target_type: str
    target_id: UUID
    relation: str
    resource: ResourceOut | None = None
    created_at: datetime


class StorageConfigUpdateIn(BaseModel):
    inherit_workspace: bool = True
    provider: Literal["researchos", "gdrive"] = "researchos"
    drive_kind: Literal["my_drive", "shared_drive"] | None = None
    drive_id: str | None = None
    drive_name: str | None = None
    root_folder_id: str | None = None
    root_folder_name: str | None = None


class StorageConfigOut(BaseModel):
    scope_type: str
    workspace_id: UUID | None = None
    project_id: UUID | None = None
    inherit_workspace: bool
    inherited_from_workspace: bool
    provider: str
    drive_kind: str | None = None
    drive_id: str | None = None
    drive_name: str | None = None
    root_folder_id: str | None = None
    root_folder_name: str | None = None
    connected_account_email: str | None = None
    connection_status: str
    quota_used_bytes: int | None = None
    quota_limit_bytes: int | None = None
    oauth_available: bool = False


class ResourceVersionCreate(BaseModel):
    version_label: str = Field(min_length=1, max_length=64)
    is_pinned_version: bool = False
    external_commit_sha: str | None = None
    parsed_preview: dict | None = None


class ResourceVersionOut(BaseModel):
    id: UUID
    resource_id: UUID
    version_label: str
    is_pinned_version: bool
    external_commit_sha: str | None = None
    parsed_preview: dict | None = None
    created_at: datetime


class IssueCreate(BaseModel):
    code: str = Field(min_length=2, max_length=32)
    title: str = Field(min_length=2, max_length=200)
    context: str | None = None
    research_question: str | None = None
    options_considered: list[str] = Field(default_factory=list)


class IssueOut(BaseModel):
    id: UUID
    project_id: UUID
    code: str
    title: str
    context: str | None = None
    research_question: str | None = None
    options_considered: list
    status: str


class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    resource_version_id: UUID | None = None
    anchor_json: dict | None = None
    parent_comment_id: UUID | None = None


class CommentOut(BaseModel):
    id: UUID
    thread_id: UUID
    author_id: UUID
    author_name: str
    resource_version_id: UUID | None = None
    anchor_json: dict | None = None
    body: str
    is_resolved: bool
    created_at: datetime


def _to_resource_out(db: Session, resource: Resource, user_id: UUID) -> ResourceOut:
    _, can_edit, can_delete, can_share, is_shared_with_me = resolve_resource_access(db, resource, user_id)
    return ResourceOut(
        id=resource.id,
        scope_type=resource.scope_type,
        workspace_id=resource.workspace_id,
        project_id=resource.project_id,
        folder_id=resource.folder_id,
        kind=resource.kind,
        resource_type=resource.resource_type,
        title=resource.title,
        description=resource.description,
        storage_provider=resource.storage_provider,
        storage_owner_id=resource.storage_owner_id,
        mime_type=resource.mime_type,
        availability_status=resource.availability_status,
        external_provider=resource.external_provider,
        external_url=resource.external_url,
        external_file_id=resource.external_file_id,
        share_scope=resource.share_scope,
        is_pinned=resource.is_pinned,
        current_version_id=resource.current_version_id,
        created_by=resource.created_by,
        can_edit=can_edit,
        can_delete=can_delete,
        can_share=can_share,
        is_shared_with_me=is_shared_with_me,
        active_link_count=active_link_count(db, resource.id),
    )


@router.get("/projects/{project_id}/resources", response_model=list[ResourceOut])
def list_project_resources(
    project_id: UUID,
    filter: Literal["all", "shared", "shared_with_me", "mine"] = "all",
    folder_id: UUID | None = None,
    q: str | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceOut]:
    require_project_role(db, project_id, user.user_id)
    stmt = (
        select(Resource)
        .where(Resource.project_id == project_id, Resource.archived_at.is_(None))
        .order_by(Resource.is_pinned.desc(), Resource.updated_at.desc())
    )
    if folder_id is not None:
        stmt = stmt.where(Resource.folder_id == folder_id)
    rows = db.execute(stmt).scalars().all()
    query_lower = q.strip().lower() if q else ""

    out: list[ResourceOut] = []
    for r in rows:
        can_view, can_edit, can_delete, can_share, is_shared_with_me = resolve_resource_access(db, r, user.user_id)
        if not can_view:
            continue
        if query_lower and query_lower not in r.title.lower() and query_lower not in (r.description or "").lower():
            continue
        is_mine = (r.owner_user_id or r.created_by) == user.user_id
        is_shared_scope = r.share_scope in ("project", "workspace", "shared_with_supervisor")
        if filter == "shared" and not is_shared_scope:
            continue
        if filter == "shared_with_me" and not is_shared_with_me:
            continue
        if filter == "mine" and not is_mine:
            continue
        out.append(_to_resource_out(db, r, user.user_id))
    return out


@router.post("/projects/{project_id}/resources", response_model=ResourceOut, status_code=201)
def create_project_resource(
    project_id: UUID,
    body: ResourceCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    is_private_or_personal = body.share_scope in ("private", "restricted") or body.kind == "result"
    resource = Resource(
        scope_type="project",
        owner_user_id=user.user_id,
        project_id=project_id,
        folder_id=body.folder_id,
        kind=body.kind,
        resource_type=body.resource_type,
        title=body.title,
        description=body.description,
        storage_provider=body.storage_provider,
        storage_owner_id=user.user_id if is_private_or_personal else None,
        mime_type=body.mime_type,
        availability_status="available",
        external_provider=body.external_provider,
        external_url=body.external_url,
        external_file_id=body.external_file_id,
        share_scope=body.share_scope,
        is_pinned=body.is_pinned,
        created_by=user.user_id,
    )
    db.add(resource)
    db.flush()

    v1 = ResourceVersion(
        resource_id=resource.id,
        version_label=body.initial_version_label,
        submission_state=body.submission_state,
        is_pinned_version=True,
        storage_provider=body.storage_provider,
        mime_type=body.mime_type,
        external_file_id=body.external_file_id,
        external_url=body.external_url,
        parsed_preview=body.parsed_preview,
        created_by=user.user_id,
    )
    db.add(v1)
    db.flush()
    resource.current_version_id = v1.id
    db.commit()
    db.refresh(resource)
    return _to_resource_out(db, resource, user.user_id)


@router.patch("/projects/{project_id}/resources/{resource_id}/share", response_model=ResourceOut)
def update_resource_share(
    project_id: UUID,
    resource_id: UUID,
    body: ResourceShareUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    resource = db.get(Resource, resource_id)
    if resource is None or resource.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    _, _, _, can_share, _ = resolve_resource_access(db, resource, user.user_id)
    if not can_share:
        raise ProblemDetailException(403, "Forbidden", "Only the resource owner or project lead can change sharing.")
    if body.share_scope is not None:
        resource.share_scope = body.share_scope
    if body.is_pinned is not None:
        resource.is_pinned = body.is_pinned
    if body.folder_id is not None:
        resource.folder_id = body.folder_id
    db.commit()
    db.refresh(resource)
    return _to_resource_out(db, resource, user.user_id)


@router.get("/projects/{project_id}/resources/{resource_id}/versions", response_model=list[ResourceVersionOut])
def list_resource_versions(
    project_id: UUID,
    resource_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceVersionOut]:
    role = require_project_role(db, project_id, user.user_id)
    resource = db.get(Resource, resource_id)
    if resource is None or resource.project_id != project_id or not can_view_resource(role, resource.share_scope):
        raise ProblemDetailException(404, "Not Found", "Resource not found or access denied.")

    stmt = (
        select(ResourceVersion)
        .where(ResourceVersion.resource_id == resource_id)
        .order_by(ResourceVersion.created_at.desc())
    )
    rows = db.execute(stmt).scalars().all()
    return [
        ResourceVersionOut(
            id=v.id,
            resource_id=v.resource_id,
            version_label=v.version_label,
            is_pinned_version=v.is_pinned_version,
            external_commit_sha=v.external_commit_sha,
            parsed_preview=v.parsed_preview,
            created_at=v.created_at,
        )
        for v in rows
    ]


@router.post("/projects/{project_id}/resources/{resource_id}/versions", response_model=ResourceVersionOut, status_code=201)
def create_resource_version(
    project_id: UUID,
    resource_id: UUID,
    body: ResourceVersionCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceVersionOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    resource = db.get(Resource, resource_id)
    if resource is None or resource.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")

    ver = ResourceVersion(
        resource_id=resource_id,
        version_label=body.version_label,
        is_pinned_version=body.is_pinned_version,
        external_commit_sha=body.external_commit_sha,
        parsed_preview=body.parsed_preview,
        created_by=user.user_id,
    )
    db.add(ver)
    db.flush()
    resource.current_version_id = ver.id
    db.commit()
    db.refresh(ver)
    return ResourceVersionOut(
        id=ver.id,
        resource_id=ver.resource_id,
        version_label=ver.version_label,
        is_pinned_version=ver.is_pinned_version,
        external_commit_sha=ver.external_commit_sha,
        parsed_preview=ver.parsed_preview,
        created_at=ver.created_at,
    )


@router.get("/projects/{project_id}/issues", response_model=list[IssueOut])
def list_project_issues(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[IssueOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(select(ResearchIssue).where(ResearchIssue.project_id == project_id).order_by(ResearchIssue.created_at.desc())).scalars().all()
    return [
        IssueOut(
            id=i.id,
            project_id=i.project_id,
            code=i.code,
            title=i.title,
            context=i.context,
            research_question=i.research_question,
            options_considered=i.options_considered,
            status=i.status,
        )
        for i in rows
    ]


@router.post("/projects/{project_id}/issues", response_model=IssueOut, status_code=201)
def create_project_issue(
    project_id: UUID,
    body: IssueCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> IssueOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    issue = ResearchIssue(
        project_id=project_id,
        code=body.code,
        title=body.title,
        context=body.context,
        research_question=body.research_question,
        options_considered=body.options_considered,
        created_by=user.user_id,
        owner_id=user.user_id,
    )
    db.add(issue)
    db.commit()
    db.refresh(issue)
    return IssueOut(
        id=issue.id,
        project_id=issue.project_id,
        code=issue.code,
        title=issue.title,
        context=issue.context,
        research_question=issue.research_question,
        options_considered=issue.options_considered,
        status=issue.status,
    )


@router.get("/projects/{project_id}/threads/{entity_type}/{entity_id}/comments", response_model=list[CommentOut])
def list_entity_comments(
    project_id: UUID,
    entity_type: Literal["resource", "issue", "review", "meeting"],
    entity_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[CommentOut]:
    role = require_project_role(db, project_id, user.user_id)
    if entity_type == "resource":
        resource = db.get(Resource, entity_id)
        if resource is None or resource.project_id != project_id or not can_view_resource(role, resource.share_scope):
            raise ProblemDetailException(404, "Not Found", "Resource not found or access denied.")

    thread = db.execute(
        select(Thread).where(Thread.project_id == project_id, Thread.entity_type == entity_type, Thread.entity_id == entity_id)
    ).scalar_one_or_none()
    if thread is None:
        return []

    rows = db.execute(
        select(Comment, User.full_name)
        .join(User, User.id == Comment.author_id)
        .where(Comment.thread_id == thread.id)
        .order_by(Comment.created_at.asc())
    ).all()
    return [
        CommentOut(
            id=c.id,
            thread_id=c.thread_id,
            author_id=c.author_id,
            author_name=author_name,
            resource_version_id=c.resource_version_id,
            anchor_json=c.anchor_json,
            body=c.body,
            is_resolved=c.is_resolved,
            created_at=c.created_at,
        )
        for c, author_name in rows
    ]


@router.post("/projects/{project_id}/threads/{entity_type}/{entity_id}/comments", response_model=CommentOut, status_code=201)
def create_entity_comment(
    project_id: UUID,
    entity_type: Literal["resource", "issue", "review", "meeting"],
    entity_id: UUID,
    body: CommentCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> CommentOut:
    role = require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    if entity_type == "resource":
        resource = db.get(Resource, entity_id)
        if resource is None or resource.project_id != project_id or not can_view_resource(role, resource.share_scope):
            raise ProblemDetailException(404, "Not Found", "Resource not found or access denied.")

    thread = db.execute(
        select(Thread).where(Thread.project_id == project_id, Thread.entity_type == entity_type, Thread.entity_id == entity_id)
    ).scalar_one_or_none()
    if thread is None:
        thread = Thread(project_id=project_id, entity_type=entity_type, entity_id=entity_id)
        db.add(thread)
        db.flush()

    comment = Comment(
        thread_id=thread.id,
        parent_comment_id=body.parent_comment_id,
        author_id=user.user_id,
        resource_version_id=body.resource_version_id,
        anchor_json=body.anchor_json,
        body=body.body,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    author = db.get(User, user.user_id)
    return CommentOut(
        id=comment.id,
        thread_id=comment.thread_id,
        author_id=comment.author_id,
        author_name=author.full_name if author else "User",
        resource_version_id=comment.resource_version_id,
        anchor_json=comment.anchor_json,
        body=comment.body,
        is_resolved=comment.is_resolved,
        created_at=comment.created_at,
    )


@router.get("/projects/{project_id}/supervisor-view")
def get_supervisor_workspace(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    require_project_role(db, project_id, user.user_id)
    shared_resources = db.execute(
        select(Resource).where(
            Resource.project_id == project_id,
            Resource.archived_at.is_(None),
            Resource.share_scope == "shared_with_supervisor",
        )
    ).scalars().all()
    waiting_issues = db.execute(
        select(ResearchIssue).where(
            ResearchIssue.project_id == project_id,
            ResearchIssue.status == "waiting_supervisor",
        )
    ).scalars().all()
    reviews = db.execute(
        select(ReviewRequest).where(ReviewRequest.project_id == project_id)
    ).scalars().all()
    return {
        "shared_resources": [{"id": str(r.id), "title": r.title, "resource_type": r.resource_type, "is_pinned": r.is_pinned} for r in shared_resources],
        "waiting_issues": [{"id": str(i.id), "code": i.code, "title": i.title} for i in waiting_issues],
        "review_requests": [{"id": str(rv.id), "title": rv.title, "status": rv.status} for rv in reviews],
    }


class ReviewCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    resource_id: UUID | None = None
    resource_version_id: UUID | None = None
    scope_note: str | None = None
    reviewer_id: UUID | None = None


class ReviewUpdate(BaseModel):
    status: Literal["pending", "in_review", "changes_requested", "approved"] | None = None
    conclusion: str | None = None


class ReviewOut(BaseModel):
    id: UUID
    project_id: UUID
    resource_id: UUID | None = None
    resource_version_id: UUID | None = None
    title: str
    scope_note: str | None = None
    status: str
    conclusion: str | None = None
    created_at: datetime


@router.get("/projects/{project_id}/reviews", response_model=list[ReviewOut])
def list_reviews(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ReviewOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(select(ReviewRequest).where(ReviewRequest.project_id == project_id).order_by(ReviewRequest.created_at.desc())).scalars().all()
    return [
        ReviewOut(
            id=r.id,
            project_id=r.project_id,
            resource_id=r.resource_id,
            resource_version_id=r.resource_version_id,
            title=r.title,
            scope_note=r.scope_note,
            status=r.status,
            conclusion=r.conclusion,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/projects/{project_id}/reviews", response_model=ReviewOut, status_code=201)
def create_review(
    project_id: UUID,
    body: ReviewCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ReviewOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    rv = ReviewRequest(
        project_id=project_id,
        resource_id=body.resource_id,
        resource_version_id=body.resource_version_id,
        title=body.title,
        scope_note=body.scope_note,
        requester_id=user.user_id,
        reviewer_id=body.reviewer_id or user.user_id,
    )
    db.add(rv)
    db.commit()
    db.refresh(rv)
    return ReviewOut(
        id=rv.id,
        project_id=rv.project_id,
        resource_id=rv.resource_id,
        resource_version_id=rv.resource_version_id,
        title=rv.title,
        scope_note=rv.scope_note,
        status=rv.status,
        conclusion=rv.conclusion,
        created_at=rv.created_at,
    )


@router.patch("/projects/{project_id}/reviews/{review_id}", response_model=ReviewOut)
def update_review(
    project_id: UUID,
    review_id: UUID,
    body: ReviewUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ReviewOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    rv = db.get(ReviewRequest, review_id)
    if rv is None or rv.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Review request not found.")
    if body.status is not None:
        rv.status = body.status
    if body.conclusion is not None:
        rv.conclusion = body.conclusion
    db.commit()
    db.refresh(rv)
    return ReviewOut(
        id=rv.id,
        project_id=rv.project_id,
        resource_id=rv.resource_id,
        resource_version_id=rv.resource_version_id,
        title=rv.title,
        scope_note=rv.scope_note,
        status=rv.status,
        conclusion=rv.conclusion,
        created_at=rv.created_at,
    )


class DecisionCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    context: str | None = None
    decision: str = Field(min_length=2)
    rationale: str | None = None
    resource_version_id: UUID | None = None


class DecisionOut(BaseModel):
    id: UUID
    project_id: UUID
    title: str
    context: str | None = None
    decision: str
    rationale: str | None = None
    resource_version_id: UUID | None = None
    decided_at: datetime


@router.get("/projects/{project_id}/decisions", response_model=list[DecisionOut])
def list_decisions(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[DecisionOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(select(DecisionRecord).where(DecisionRecord.project_id == project_id).order_by(DecisionRecord.decided_at.desc())).scalars().all()
    return [
        DecisionOut(
            id=d.id,
            project_id=d.project_id,
            title=d.title,
            context=d.context,
            decision=d.decision,
            rationale=d.rationale,
            resource_version_id=d.resource_version_id,
            decided_at=d.decided_at,
        )
        for d in rows
    ]


@router.post("/projects/{project_id}/decisions", response_model=DecisionOut, status_code=201)
def create_decision(
    project_id: UUID,
    body: DecisionCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> DecisionOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    rec = DecisionRecord(
        project_id=project_id,
        title=body.title,
        context=body.context,
        decision=body.decision,
        rationale=body.rationale,
        resource_version_id=body.resource_version_id,
        decided_by=user.user_id,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return DecisionOut(
        id=rec.id,
        project_id=rec.project_id,
        title=rec.title,
        context=rec.context,
        decision=rec.decision,
        rationale=rec.rationale,
        resource_version_id=rec.resource_version_id,
        decided_at=rec.decided_at,
    )


class BriefingCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    period_label: str = Field(min_length=2, max_length=80)
    work_done: str = ""
    key_findings: str = ""
    blockers: str = ""
    decisions_summary: str = ""
    guidance_questions: str = ""
    next_plan: str = ""


class BriefingOut(BaseModel):
    id: UUID
    project_id: UUID
    title: str
    period_label: str
    work_done: str
    key_findings: str
    blockers: str
    decisions_summary: str
    guidance_questions: str
    next_plan: str
    status: str
    shared_at: datetime | None = None
    created_at: datetime


@router.get("/projects/{project_id}/briefings", response_model=list[BriefingOut])
def list_briefings(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[BriefingOut]:
    role = require_project_role(db, project_id, user.user_id)
    stmt = select(ResearchBriefing).where(ResearchBriefing.project_id == project_id)
    if role == "supervisor":
        stmt = stmt.where(ResearchBriefing.status == "shared")
    rows = db.execute(stmt.order_by(ResearchBriefing.created_at.desc())).scalars().all()
    return [
        BriefingOut(
            id=b.id,
            project_id=b.project_id,
            title=b.title,
            period_label=b.period_label,
            work_done=b.work_done,
            key_findings=b.key_findings,
            blockers=b.blockers,
            decisions_summary=b.decisions_summary,
            guidance_questions=b.guidance_questions,
            next_plan=b.next_plan,
            status=b.status,
            shared_at=b.shared_at,
            created_at=b.created_at,
        )
        for b in rows
    ]


@router.post("/projects/{project_id}/briefings", response_model=BriefingOut, status_code=201)
def create_briefing(
    project_id: UUID,
    body: BriefingCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> BriefingOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    b = ResearchBriefing(
        project_id=project_id,
        title=body.title,
        period_label=body.period_label,
        work_done=body.work_done,
        key_findings=body.key_findings,
        blockers=body.blockers,
        decisions_summary=body.decisions_summary,
        guidance_questions=body.guidance_questions,
        next_plan=body.next_plan,
        created_by=user.user_id,
    )
    db.add(b)
    db.commit()
    db.refresh(b)
    return BriefingOut(
        id=b.id,
        project_id=b.project_id,
        title=b.title,
        period_label=b.period_label,
        work_done=b.work_done,
        key_findings=b.key_findings,
        blockers=b.blockers,
        decisions_summary=b.decisions_summary,
        guidance_questions=b.guidance_questions,
        next_plan=b.next_plan,
        status=b.status,
        shared_at=b.shared_at,
        created_at=b.created_at,
    )


# --- Federated Folders, Resource Links, Promote to Shared, Delete & Central Storage Config ---


@router.get("/projects/{project_id}/folders", response_model=list[ResourceFolderOut])
def list_project_folders(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceFolderOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(
        select(ResourceFolder)
        .where(ResourceFolder.project_id == project_id)
        .order_by(ResourceFolder.created_at.asc())
    ).scalars().all()
    return [
        ResourceFolderOut(
            id=f.id,
            scope_type=f.scope_type,
            project_id=f.project_id,
            parent_id=f.parent_id,
            name=f.name,
            created_at=f.created_at,
        )
        for f in rows
    ]


@router.post("/projects/{project_id}/folders", response_model=ResourceFolderOut, status_code=201)
def create_project_folder(
    project_id: UUID,
    body: ResourceFolderCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceFolderOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    folder = ResourceFolder(
        scope_type="project",
        project_id=project_id,
        parent_id=body.parent_id,
        name=body.name.strip(),
        created_by=user.user_id,
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return ResourceFolderOut(
        id=folder.id,
        scope_type=folder.scope_type,
        project_id=folder.project_id,
        parent_id=folder.parent_id,
        name=folder.name,
        created_at=folder.created_at,
    )


@router.delete("/projects/{project_id}/folders/{folder_id}", status_code=204)
def delete_project_folder(
    project_id: UUID,
    folder_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    role = require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    folder = db.get(ResourceFolder, folder_id)
    if folder is None or folder.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Folder not found.")
    if role != "lead" and folder.created_by != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the folder creator or project lead can delete this folder.")
    # Detach resources from folder (never delete underlying resources)
    for res in db.execute(select(Resource).where(Resource.folder_id == folder.id)).scalars().all():
        res.folder_id = folder.parent_id
    db.delete(folder)
    db.commit()
    return Response(status_code=204)


@router.get("/projects/{project_id}/links", response_model=list[ResourceLinkOut])
def list_project_resource_links(
    project_id: UUID,
    source_type: str | None = None,
    source_id: UUID | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceLinkOut]:
    require_project_role(db, project_id, user.user_id)
    stmt = select(ResourceLink).where(ResourceLink.project_id == project_id)
    if source_type is not None:
        stmt = stmt.where(ResourceLink.source_type == source_type)
    if source_id is not None:
        stmt = stmt.where(ResourceLink.source_id == source_id)
    links = db.execute(stmt.order_by(ResourceLink.created_at.asc())).scalars().all()
    out: list[ResourceLinkOut] = []
    for lnk in links:
        res = db.get(Resource, lnk.target_id) if lnk.target_type == "resource" else None
        if res is not None:
            can_view, *_ = resolve_resource_access(db, res, user.user_id)
            if not can_view:
                continue
        out.append(
            ResourceLinkOut(
                id=lnk.id,
                project_id=lnk.project_id,
                source_type=lnk.source_type,
                source_id=lnk.source_id,
                target_type=lnk.target_type,
                target_id=lnk.target_id,
                relation=lnk.relation,
                resource=_to_resource_out(db, res, user.user_id) if res else None,
                created_at=lnk.created_at,
            )
        )
    return out


@router.post("/projects/{project_id}/links", response_model=ResourceLinkOut, status_code=201)
def create_project_resource_link(
    project_id: UUID,
    body: ResourceLinkCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceLinkOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    res = db.get(Resource, body.target_id)
    if res is None or res.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Target resource not found.")
    can_view, *_ = resolve_resource_access(db, res, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to link this resource.")

    existing = db.execute(
        select(ResourceLink).where(
            ResourceLink.source_type == body.source_type,
            ResourceLink.source_id == body.source_id,
            ResourceLink.target_type == "resource",
            ResourceLink.target_id == body.target_id,
            ResourceLink.relation == body.relation,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return ResourceLinkOut(
            id=existing.id,
            project_id=existing.project_id,
            source_type=existing.source_type,
            source_id=existing.source_id,
            target_type=existing.target_type,
            target_id=existing.target_id,
            relation=existing.relation,
            resource=_to_resource_out(db, res, user.user_id),
            created_at=existing.created_at,
        )

    link = ResourceLink(
        project_id=project_id,
        source_type=body.source_type,
        source_id=body.source_id,
        target_type="resource",
        target_id=body.target_id,
        relation=body.relation,
        created_by=user.user_id,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return ResourceLinkOut(
        id=link.id,
        project_id=link.project_id,
        source_type=link.source_type,
        source_id=link.source_id,
        target_type=link.target_type,
        target_id=link.target_id,
        relation=link.relation,
        resource=_to_resource_out(db, res, user.user_id),
        created_at=link.created_at,
    )


@router.delete("/projects/{project_id}/links/{link_id}", status_code=204)
def delete_project_resource_link(
    project_id: UUID,
    link_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    link = db.get(ResourceLink, link_id)
    if link is None or link.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Resource link not found.")
    # Unlinking NEVER deletes the source resource
    db.delete(link)
    db.commit()
    return Response(status_code=204)


@router.post("/resources/{resource_id}/promote-shared", response_model=ResourceOut, status_code=201)
def promote_resource_to_shared(
    resource_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceOut:
    """Create an official shared copy in project shared scope without deleting the source."""
    source = db.get(Resource, resource_id)
    if source is None or source.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    can_view, *_ = resolve_resource_access(db, source, user.user_id)
    if not can_view or source.project_id is None:
        raise ProblemDetailException(403, "Forbidden", "You do not have permission to promote this resource.")
    require_project_role(db, source.project_id, user.user_id, allowed_roles=("lead", "member"))

    storage_status = get_or_build_storage_status(
        db, scope_type="project", workspace_id=source.workspace_id, project_id=source.project_id
    )
    shared = Resource(
        scope_type="project",
        owner_user_id=user.user_id,
        project_id=source.project_id,
        kind="resource",
        resource_type=source.resource_type,
        title=source.title,
        description=source.description,
        storage_provider=storage_status["provider"] if storage_status["connection_status"] == "connected" else source.storage_provider,
        mime_type=source.mime_type,
        availability_status="available",
        external_provider=source.external_provider,
        external_url=source.external_url,
        external_file_id=source.external_file_id,
        share_scope="project",
        is_pinned=True,
        created_by=user.user_id,
    )
    db.add(shared)
    db.flush()
    v1 = ResourceVersion(
        resource_id=shared.id,
        version_label="v1.0 (Chính thức)",
        submission_state="approved",
        is_pinned_version=True,
        storage_provider=shared.storage_provider,
        external_file_id=shared.external_file_id,
        external_url=shared.external_url,
        created_by=user.user_id,
    )
    db.add(v1)
    db.flush()
    shared.current_version_id = v1.id
    db.add(
        AuditLog(
            actor_id=user.user_id,
            project_id=source.project_id,
            action="resource.promoted_to_shared",
            target_type="resource",
            target_id=shared.id,
            metadata_json={"source_resource_id": str(source.id)},
        )
    )
    db.commit()
    db.refresh(shared)
    return _to_resource_out(db, shared, user.user_id)


@router.delete("/resources/{resource_id}", status_code=204)
def delete_resource(
    resource_id: UUID,
    force: bool = False,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    resource = db.get(Resource, resource_id)
    if resource is None or resource.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    _, _, can_delete, _, _ = resolve_resource_access(db, resource, user.user_id)
    if not can_delete:
        raise ProblemDetailException(403, "Forbidden", "You do not have permission to delete this resource.")
    links_n = active_link_count(db, resource.id)
    if links_n > 0 and not force:
        raise ProblemDetailException(
            409,
            "Resource Has Active Links",
            f"Tài nguyên này đang được liên kết tại {links_n} nơi. Xác nhận xóa nếu muốn gỡ tất cả liên kết.",
        )
    resource.archived_at = datetime.now(timezone.utc)
    db.execute(delete(ResourceLink).where(ResourceLink.target_type == "resource", ResourceLink.target_id == resource.id))
    db.commit()
    return Response(status_code=204)


@router.get("/workspaces/{workspace_id}/storage-config", response_model=StorageConfigOut)
def get_workspace_storage_config(
    workspace_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_workspace_role(db, workspace_id, user.user_id)
    return StorageConfigOut(**get_or_build_storage_status(db, scope_type="workspace", workspace_id=workspace_id, project_id=None))


@router.put("/workspaces/{workspace_id}/storage-config", response_model=StorageConfigOut)
def update_workspace_storage_config(
    workspace_id: UUID,
    body: StorageConfigUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_workspace_role(db, workspace_id, user.user_id, allowed_roles=("owner", "admin"))
    settings = get_settings()
    oauth_ready = bool(getattr(settings, "google_client_id", ""))
    if body.provider == "gdrive" and not oauth_ready:
        raise ProblemDetailException(
            501,
            "Google Drive OAuth Not Configured",
            "Chưa cấu hình Google OAuth Client ID trên máy chủ. Không thể giả lập kết nối Google Drive.",
        )

    cfg = db.execute(
        select(StorageConfig).where(StorageConfig.scope_type == "workspace", StorageConfig.workspace_id == workspace_id)
    ).scalar_one_or_none()
    if cfg is None:
        cfg = StorageConfig(scope_type="workspace", workspace_id=workspace_id, inherit_workspace=False)
        db.add(cfg)
    cfg.provider = body.provider
    cfg.drive_kind = body.drive_kind
    cfg.drive_id = body.drive_id
    cfg.drive_name = body.drive_name
    cfg.root_folder_id = body.root_folder_id
    cfg.root_folder_name = body.root_folder_name
    cfg.connected_by_user_id = user.user_id
    cfg.connection_status = "connected" if body.provider == "gdrive" else "not_configured"
    db.commit()
    return StorageConfigOut(**get_or_build_storage_status(db, scope_type="workspace", workspace_id=workspace_id, project_id=None))


@router.get("/projects/{project_id}/storage-config", response_model=StorageConfigOut)
def get_project_storage_config(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_project_role(db, project_id, user.user_id)
    proj = db.get(Project, project_id)
    return StorageConfigOut(
        **get_or_build_storage_status(
            db, scope_type="project", workspace_id=proj.workspace_id if proj else None, project_id=project_id
        )
    )


@router.put("/projects/{project_id}/storage-config", response_model=StorageConfigOut)
def update_project_storage_config(
    project_id: UUID,
    body: StorageConfigUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead",))
    settings = get_settings()
    oauth_ready = bool(getattr(settings, "google_client_id", ""))
    if not body.inherit_workspace and body.provider == "gdrive" and not oauth_ready:
        raise ProblemDetailException(
            501,
            "Google Drive OAuth Not Configured",
            "Chưa cấu hình Google OAuth Client ID trên máy chủ. Không thể giả lập kết nối Google Drive.",
        )

    proj = db.get(Project, project_id)
    cfg = db.execute(
        select(StorageConfig).where(StorageConfig.scope_type == "project", StorageConfig.project_id == project_id)
    ).scalar_one_or_none()
    if cfg is None:
        cfg = StorageConfig(
            scope_type="project",
            workspace_id=proj.workspace_id if proj else None,
            project_id=project_id,
        )
        db.add(cfg)
    cfg.inherit_workspace = body.inherit_workspace
    cfg.provider = body.provider
    cfg.drive_kind = body.drive_kind
    cfg.drive_id = body.drive_id
    cfg.drive_name = body.drive_name
    cfg.root_folder_id = body.root_folder_id
    cfg.root_folder_name = body.root_folder_name
    cfg.connected_by_user_id = user.user_id
    cfg.connection_status = "connected" if (not body.inherit_workspace and body.provider == "gdrive") else "not_configured"
    db.commit()
    return StorageConfigOut(
        **get_or_build_storage_status(
            db, scope_type="project", workspace_id=proj.workspace_id if proj else None, project_id=project_id
        )
    )


class SignedUploadRequestIn(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    mime_type: str | None = None


@router.get("/storage/oauth/google/status")
def get_google_oauth_status(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    drive_adapter = GoogleDriveAdapter()
    supa_adapter = SupabaseStorageAdapter()
    conns = db.execute(
        select(OAuthConnection).where(OAuthConnection.user_id == user.user_id, OAuthConnection.provider == "google_drive")
    ).scalars().all()
    primary = conns[0] if conns else None
    return {
        "oauth_configured": drive_adapter.is_configured,
        "supabase_storage_configured": supa_adapter.is_configured,
        "status": primary.status if primary else ("ready" if drive_adapter.is_configured else "not_configured"),
        "account_email": primary.account_email if primary else None,
        "scopes": primary.scopes if primary else [],
        "connections": [
            {
                "id": str(c.id),
                "account_email": c.account_email,
                "status": c.status,
                "scopes": c.scopes,
                "purpose": (c.encrypted_meta or {}).get("purpose", "personal"),
            }
            for c in conns
        ],
    }


@router.get("/storage/oauth/google/authorize")
def authorize_google_drive(
    purpose: Literal["personal", "central"] = "personal",
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    drive_adapter = GoogleDriveAdapter()
    state_token = f"{user.user_id}:{purpose}"
    return {"auth_url": drive_adapter.build_auth_url(state=state_token), "scope": DRIVE_FILE_SCOPE}


@router.get("/storage/oauth/google/callback")
async def callback_google_drive(
    code: str,
    state: str,
    db: Session = Depends(get_db_session),
) -> dict:
    drive_adapter = GoogleDriveAdapter()
    parts = state.split(":", 1)
    try:
        user_id = UUID(parts[0])
    except ValueError as exc:
        raise ProblemDetailException(400, "Invalid OAuth State", "Malformed state parameter.") from exc
    purpose = parts[1] if len(parts) > 1 and parts[1] in ("personal", "central") else "personal"

    tokens = await drive_adapter.exchange_code(code)
    access_token = tokens.get("access_token", "")
    refresh_token = tokens.get("refresh_token", "")
    about = await drive_adapter.get_about_quota(access_token)
    email = about.get("user", {}).get("emailAddress")

    conn = db.execute(
        select(OAuthConnection).where(
            OAuthConnection.user_id == user_id,
            OAuthConnection.provider == "google_drive",
        )
    ).scalar_one_or_none()
    if conn is None:
        conn = OAuthConnection(user_id=user_id, provider="google_drive")
        db.add(conn)
    conn.account_email = email
    conn.scopes = [DRIVE_FILE_SCOPE]
    conn.status = "connected"
    conn.encrypted_meta = {
        "purpose": purpose,
        "access_token_enc": encrypt_secret(access_token) if access_token else "",
        "refresh_token_enc": encrypt_secret(refresh_token) if refresh_token else "",
        "quota": about.get("storageQuota", {}),
    }
    db.commit()
    return {"status": "connected", "account_email": email, "purpose": purpose, "scopes": conn.scopes}


@router.delete("/storage/oauth/google/connections/{connection_id}", status_code=204)
def disconnect_google_drive(
    connection_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    conn = db.get(OAuthConnection, connection_id)
    if conn is None or conn.user_id != user.user_id:
        raise ProblemDetailException(404, "Not Found", "OAuth connection not found.")
    db.delete(conn)
    db.commit()
    return Response(status_code=204)


@router.post("/projects/{project_id}/resources/upload-url")
def create_resource_upload_url(
    project_id: UUID,
    body: SignedUploadRequestIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    supa = SupabaseStorageAdapter()
    safe_name = body.filename.replace("/", "_").replace("\\", "_")
    storage_path = f"projects/{project_id}/{user.user_id}/{safe_name}"
    signed_url = supa.create_signed_upload_url(storage_path, expires_in_seconds=300)
    return {"upload_url": signed_url, "storage_path": storage_path, "bucket": supa.bucket}


@router.get("/resources/{resource_id}/download-url")
def get_resource_download_url(
    resource_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    resource = db.get(Resource, resource_id)
    if resource is None or resource.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    can_view, *_ = resolve_resource_access(db, resource, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this resource.")

    if resource.external_url:
        return {"download_url": resource.external_url, "provider": resource.storage_provider}

    ver = db.get(ResourceVersion, resource.current_version_id) if resource.current_version_id else None
    if ver and ver.storage_path:
        supa = SupabaseStorageAdapter()
        return {"download_url": supa.create_signed_download_url(ver.storage_path, expires_in_seconds=300), "provider": "researchos"}

    raise ProblemDetailException(404, "No File Attached", "This resource does not have an attached file or URL yet.")


@router.post("/projects/{project_id}/briefings/{briefing_id}/share", response_model=BriefingOut)
def share_briefing(
    project_id: UUID,
    briefing_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> BriefingOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    b = db.get(ResearchBriefing, briefing_id)
    if b is None or b.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Briefing not found.")
    b.status = "shared"
    b.shared_by = user.user_id
    b.shared_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(b)
    return BriefingOut(
        id=b.id,
        project_id=b.project_id,
        title=b.title,
        period_label=b.period_label,
        work_done=b.work_done,
        key_findings=b.key_findings,
        blockers=b.blockers,
        decisions_summary=b.decisions_summary,
        guidance_questions=b.guidance_questions,
        next_plan=b.next_plan,
        status=b.status,
        shared_at=b.shared_at,
        created_at=b.created_at,
    )


# --- Federated Folders, Resource Links, Promote to Shared, Delete & Central Storage Config ---


@router.get("/projects/{project_id}/folders", response_model=list[ResourceFolderOut])
def list_project_folders(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceFolderOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(
        select(ResourceFolder)
        .where(ResourceFolder.project_id == project_id)
        .order_by(ResourceFolder.created_at.asc())
    ).scalars().all()
    return [
        ResourceFolderOut(
            id=f.id,
            scope_type=f.scope_type,
            project_id=f.project_id,
            parent_id=f.parent_id,
            name=f.name,
            created_at=f.created_at,
        )
        for f in rows
    ]


@router.post("/projects/{project_id}/folders", response_model=ResourceFolderOut, status_code=201)
def create_project_folder(
    project_id: UUID,
    body: ResourceFolderCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceFolderOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    folder = ResourceFolder(
        scope_type="project",
        project_id=project_id,
        parent_id=body.parent_id,
        name=body.name.strip(),
        created_by=user.user_id,
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return ResourceFolderOut(
        id=folder.id,
        scope_type=folder.scope_type,
        project_id=folder.project_id,
        parent_id=folder.parent_id,
        name=folder.name,
        created_at=folder.created_at,
    )


@router.delete("/projects/{project_id}/folders/{folder_id}", status_code=204)
def delete_project_folder(
    project_id: UUID,
    folder_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    role = require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    folder = db.get(ResourceFolder, folder_id)
    if folder is None or folder.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Folder not found.")
    if role != "lead" and folder.created_by != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the folder creator or project lead can delete this folder.")
    # Detach resources from folder (never delete underlying resources)
    for res in db.execute(select(Resource).where(Resource.folder_id == folder.id)).scalars().all():
        res.folder_id = folder.parent_id
    db.delete(folder)
    db.commit()
    return Response(status_code=204)


@router.get("/projects/{project_id}/links", response_model=list[ResourceLinkOut])
def list_project_resource_links(
    project_id: UUID,
    source_type: str | None = None,
    source_id: UUID | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceLinkOut]:
    require_project_role(db, project_id, user.user_id)
    stmt = select(ResourceLink).where(ResourceLink.project_id == project_id)
    if source_type is not None:
        stmt = stmt.where(ResourceLink.source_type == source_type)
    if source_id is not None:
        stmt = stmt.where(ResourceLink.source_id == source_id)
    links = db.execute(stmt.order_by(ResourceLink.created_at.asc())).scalars().all()
    out: list[ResourceLinkOut] = []
    for lnk in links:
        res = db.get(Resource, lnk.target_id) if lnk.target_type == "resource" else None
        if res is not None:
            can_view, *_ = resolve_resource_access(db, res, user.user_id)
            if not can_view:
                continue
        out.append(
            ResourceLinkOut(
                id=lnk.id,
                project_id=lnk.project_id,
                source_type=lnk.source_type,
                source_id=lnk.source_id,
                target_type=lnk.target_type,
                target_id=lnk.target_id,
                relation=lnk.relation,
                resource=_to_resource_out(db, res, user.user_id) if res else None,
                created_at=lnk.created_at,
            )
        )
    return out


@router.post("/projects/{project_id}/links", response_model=ResourceLinkOut, status_code=201)
def create_project_resource_link(
    project_id: UUID,
    body: ResourceLinkCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceLinkOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    res = db.get(Resource, body.target_id)
    if res is None or res.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Target resource not found.")
    can_view, *_ = resolve_resource_access(db, res, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to link this resource.")

    existing = db.execute(
        select(ResourceLink).where(
            ResourceLink.source_type == body.source_type,
            ResourceLink.source_id == body.source_id,
            ResourceLink.target_type == "resource",
            ResourceLink.target_id == body.target_id,
            ResourceLink.relation == body.relation,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return ResourceLinkOut(
            id=existing.id,
            project_id=existing.project_id,
            source_type=existing.source_type,
            source_id=existing.source_id,
            target_type=existing.target_type,
            target_id=existing.target_id,
            relation=existing.relation,
            resource=_to_resource_out(db, res, user.user_id),
            created_at=existing.created_at,
        )

    link = ResourceLink(
        project_id=project_id,
        source_type=body.source_type,
        source_id=body.source_id,
        target_type="resource",
        target_id=body.target_id,
        relation=body.relation,
        created_by=user.user_id,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return ResourceLinkOut(
        id=link.id,
        project_id=link.project_id,
        source_type=link.source_type,
        source_id=link.source_id,
        target_type=link.target_type,
        target_id=link.target_id,
        relation=link.relation,
        resource=_to_resource_out(db, res, user.user_id),
        created_at=link.created_at,
    )


@router.delete("/projects/{project_id}/links/{link_id}", status_code=204)
def delete_project_resource_link(
    project_id: UUID,
    link_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    link = db.get(ResourceLink, link_id)
    if link is None or link.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Resource link not found.")
    # Unlinking NEVER deletes the source resource
    db.delete(link)
    db.commit()
    return Response(status_code=204)


@router.post("/resources/{resource_id}/promote-shared", response_model=ResourceOut, status_code=201)
def promote_resource_to_shared(
    resource_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceOut:
    """Create an official shared copy in project shared scope without deleting the source."""
    source = db.get(Resource, resource_id)
    if source is None or source.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    can_view, *_ = resolve_resource_access(db, source, user.user_id)
    if not can_view or source.project_id is None:
        raise ProblemDetailException(403, "Forbidden", "You do not have permission to promote this resource.")
    require_project_role(db, source.project_id, user.user_id, allowed_roles=("lead", "member"))

    storage_status = get_or_build_storage_status(
        db, scope_type="project", workspace_id=source.workspace_id, project_id=source.project_id
    )
    shared = Resource(
        scope_type="project",
        owner_user_id=user.user_id,
        project_id=source.project_id,
        kind="resource",
        resource_type=source.resource_type,
        title=source.title,
        description=source.description,
        storage_provider=storage_status["provider"] if storage_status["connection_status"] == "connected" else source.storage_provider,
        mime_type=source.mime_type,
        availability_status="available",
        external_provider=source.external_provider,
        external_url=source.external_url,
        external_file_id=source.external_file_id,
        share_scope="project",
        is_pinned=True,
        created_by=user.user_id,
    )
    db.add(shared)
    db.flush()
    v1 = ResourceVersion(
        resource_id=shared.id,
        version_label="v1.0 (Chính thức)",
        submission_state="approved",
        is_pinned_version=True,
        storage_provider=shared.storage_provider,
        external_file_id=shared.external_file_id,
        external_url=shared.external_url,
        created_by=user.user_id,
    )
    db.add(v1)
    db.flush()
    shared.current_version_id = v1.id
    db.add(
        AuditLog(
            actor_id=user.user_id,
            project_id=source.project_id,
            action="resource.promoted_to_shared",
            target_type="resource",
            target_id=shared.id,
            metadata_json={"source_resource_id": str(source.id)},
        )
    )
    db.commit()
    db.refresh(shared)
    return _to_resource_out(db, shared, user.user_id)


@router.delete("/resources/{resource_id}", status_code=204)
def delete_resource(
    resource_id: UUID,
    force: bool = False,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    resource = db.get(Resource, resource_id)
    if resource is None or resource.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    _, _, can_delete, _, _ = resolve_resource_access(db, resource, user.user_id)
    if not can_delete:
        raise ProblemDetailException(403, "Forbidden", "You do not have permission to delete this resource.")
    links_n = active_link_count(db, resource.id)
    if links_n > 0 and not force:
        raise ProblemDetailException(
            409,
            "Resource Has Active Links",
            f"Tài nguyên này đang được liên kết tại {links_n} nơi. Xác nhận xóa nếu muốn gỡ tất cả liên kết.",
        )
    resource.archived_at = datetime.now(timezone.utc)
    db.execute(delete(ResourceLink).where(ResourceLink.target_type == "resource", ResourceLink.target_id == resource.id))
    db.commit()
    return Response(status_code=204)


@router.get("/workspaces/{workspace_id}/storage-config", response_model=StorageConfigOut)
def get_workspace_storage_config(
    workspace_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_workspace_role(db, workspace_id, user.user_id)
    return StorageConfigOut(**get_or_build_storage_status(db, scope_type="workspace", workspace_id=workspace_id, project_id=None))


@router.put("/workspaces/{workspace_id}/storage-config", response_model=StorageConfigOut)
def update_workspace_storage_config(
    workspace_id: UUID,
    body: StorageConfigUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_workspace_role(db, workspace_id, user.user_id, allowed_roles=("owner", "admin"))
    settings = get_settings()
    oauth_ready = bool(getattr(settings, "google_client_id", ""))
    if body.provider == "gdrive" and not oauth_ready:
        raise ProblemDetailException(
            501,
            "Google Drive OAuth Not Configured",
            "Chưa cấu hình Google OAuth Client ID trên máy chủ. Không thể giả lập kết nối Google Drive.",
        )

    cfg = db.execute(
        select(StorageConfig).where(StorageConfig.scope_type == "workspace", StorageConfig.workspace_id == workspace_id)
    ).scalar_one_or_none()
    if cfg is None:
        cfg = StorageConfig(scope_type="workspace", workspace_id=workspace_id, inherit_workspace=False)
        db.add(cfg)
    cfg.provider = body.provider
    cfg.drive_kind = body.drive_kind
    cfg.drive_id = body.drive_id
    cfg.drive_name = body.drive_name
    cfg.root_folder_id = body.root_folder_id
    cfg.root_folder_name = body.root_folder_name
    cfg.connected_by_user_id = user.user_id
    cfg.connection_status = "connected" if body.provider == "gdrive" else "not_configured"
    db.commit()
    return StorageConfigOut(**get_or_build_storage_status(db, scope_type="workspace", workspace_id=workspace_id, project_id=None))


@router.get("/projects/{project_id}/storage-config", response_model=StorageConfigOut)
def get_project_storage_config(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_project_role(db, project_id, user.user_id)
    proj = db.get(Project, project_id)
    return StorageConfigOut(
        **get_or_build_storage_status(
            db, scope_type="project", workspace_id=proj.workspace_id if proj else None, project_id=project_id
        )
    )


@router.put("/projects/{project_id}/storage-config", response_model=StorageConfigOut)
def update_project_storage_config(
    project_id: UUID,
    body: StorageConfigUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> StorageConfigOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead",))
    settings = get_settings()
    oauth_ready = bool(getattr(settings, "google_client_id", ""))
    if not body.inherit_workspace and body.provider == "gdrive" and not oauth_ready:
        raise ProblemDetailException(
            501,
            "Google Drive OAuth Not Configured",
            "Chưa cấu hình Google OAuth Client ID trên máy chủ. Không thể giả lập kết nối Google Drive.",
        )

    proj = db.get(Project, project_id)
    cfg = db.execute(
        select(StorageConfig).where(StorageConfig.scope_type == "project", StorageConfig.project_id == project_id)
    ).scalar_one_or_none()
    if cfg is None:
        cfg = StorageConfig(
            scope_type="project",
            workspace_id=proj.workspace_id if proj else None,
            project_id=project_id,
        )
        db.add(cfg)
    cfg.inherit_workspace = body.inherit_workspace
    cfg.provider = body.provider
    cfg.drive_kind = body.drive_kind
    cfg.drive_id = body.drive_id
    cfg.drive_name = body.drive_name
    cfg.root_folder_id = body.root_folder_id
    cfg.root_folder_name = body.root_folder_name
    cfg.connected_by_user_id = user.user_id
    cfg.connection_status = "connected" if (not body.inherit_workspace and body.provider == "gdrive") else "not_configured"
    db.commit()
    return StorageConfigOut(
        **get_or_build_storage_status(
            db, scope_type="project", workspace_id=proj.workspace_id if proj else None, project_id=project_id
        )
    )


class SignedUploadRequestIn(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    mime_type: str | None = None


@router.get("/storage/oauth/google/status")
def get_google_oauth_status(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    drive_adapter = GoogleDriveAdapter()
    supa_adapter = SupabaseStorageAdapter()
    conns = db.execute(
        select(OAuthConnection).where(OAuthConnection.user_id == user.user_id, OAuthConnection.provider == "google_drive")
    ).scalars().all()
    primary = conns[0] if conns else None
    return {
        "oauth_configured": drive_adapter.is_configured,
        "supabase_storage_configured": supa_adapter.is_configured,
        "status": primary.status if primary else ("ready" if drive_adapter.is_configured else "not_configured"),
        "account_email": primary.account_email if primary else None,
        "scopes": primary.scopes if primary else [],
        "connections": [
            {
                "id": str(c.id),
                "account_email": c.account_email,
                "status": c.status,
                "scopes": c.scopes,
                "purpose": (c.encrypted_meta or {}).get("purpose", "personal"),
            }
            for c in conns
        ],
    }


@router.get("/storage/oauth/google/authorize")
def authorize_google_drive(
    purpose: Literal["personal", "central"] = "personal",
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    drive_adapter = GoogleDriveAdapter()
    state_token = f"{user.user_id}:{purpose}"
    return {"auth_url": drive_adapter.build_auth_url(state=state_token), "scope": DRIVE_FILE_SCOPE}


@router.get("/storage/oauth/google/callback")
async def callback_google_drive(
    code: str,
    state: str,
    db: Session = Depends(get_db_session),
) -> dict:
    drive_adapter = GoogleDriveAdapter()
    parts = state.split(":", 1)
    try:
        user_id = UUID(parts[0])
    except ValueError as exc:
        raise ProblemDetailException(400, "Invalid OAuth State", "Malformed state parameter.") from exc
    purpose = parts[1] if len(parts) > 1 and parts[1] in ("personal", "central") else "personal"

    tokens = await drive_adapter.exchange_code(code)
    access_token = tokens.get("access_token", "")
    refresh_token = tokens.get("refresh_token", "")
    about = await drive_adapter.get_about_quota(access_token)
    email = about.get("user", {}).get("emailAddress")

    conn = db.execute(
        select(OAuthConnection).where(
            OAuthConnection.user_id == user_id,
            OAuthConnection.provider == "google_drive",
        )
    ).scalar_one_or_none()
    if conn is None:
        conn = OAuthConnection(user_id=user_id, provider="google_drive")
        db.add(conn)
    conn.account_email = email
    conn.scopes = [DRIVE_FILE_SCOPE]
    conn.status = "connected"
    conn.encrypted_meta = {
        "purpose": purpose,
        "access_token_enc": encrypt_secret(access_token) if access_token else "",
        "refresh_token_enc": encrypt_secret(refresh_token) if refresh_token else "",
        "quota": about.get("storageQuota", {}),
    }
    db.commit()
    return {"status": "connected", "account_email": email, "purpose": purpose, "scopes": conn.scopes}


@router.delete("/storage/oauth/google/connections/{connection_id}", status_code=204)
def disconnect_google_drive(
    connection_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    conn = db.get(OAuthConnection, connection_id)
    if conn is None or conn.user_id != user.user_id:
        raise ProblemDetailException(404, "Not Found", "OAuth connection not found.")
    db.delete(conn)
    db.commit()
    return Response(status_code=204)


@router.post("/projects/{project_id}/resources/upload-url")
def create_resource_upload_url(
    project_id: UUID,
    body: SignedUploadRequestIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    supa = SupabaseStorageAdapter()
    safe_name = body.filename.replace("/", "_").replace("\\", "_")
    storage_path = f"projects/{project_id}/{user.user_id}/{safe_name}"
    signed_url = supa.create_signed_upload_url(storage_path, expires_in_seconds=300)
    return {"upload_url": signed_url, "storage_path": storage_path, "bucket": supa.bucket}


@router.get("/resources/{resource_id}/download-url")
def get_resource_download_url(
    resource_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    resource = db.get(Resource, resource_id)
    if resource is None or resource.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    can_view, *_ = resolve_resource_access(db, resource, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this resource.")

    if resource.external_url:
        return {"download_url": resource.external_url, "provider": resource.storage_provider}

    ver = db.get(ResourceVersion, resource.current_version_id) if resource.current_version_id else None
    if ver and ver.storage_path:
        supa = SupabaseStorageAdapter()
        return {"download_url": supa.create_signed_download_url(ver.storage_path, expires_in_seconds=300), "provider": "researchos"}

    raise ProblemDetailException(404, "No File Attached", "This resource does not have an attached file or URL yet.")
