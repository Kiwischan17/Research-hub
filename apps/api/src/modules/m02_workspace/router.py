from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, can_view_resource, get_current_user, get_db_session, require_project_role
from modules.m00_core.models import User
from modules.m02_workspace.models import (
    Comment,
    ResearchIssue,
    Resource,
    ResourceVersion,
    ReviewRequest,
    Thread,
)

router = APIRouter(tags=["M02 Research Workspace"])


class ResourceCreate(BaseModel):
    kind: Literal["resource", "result"] = "resource"
    resource_type: Literal["notebook", "code", "dataset", "pdf", "doc", "sheet", "slide", "image", "link", "other"] = "notebook"
    title: str = Field(min_length=2, max_length=200)
    description: str | None = None
    external_provider: Literal["github", "gdrive", "colab", "other"] | None = None
    external_url: str | None = None
    share_scope: Literal["project", "lead_only", "shared_with_supervisor"] = "project"
    is_pinned: bool = False
    initial_version_label: str = "v1.0"
    parsed_preview: dict | None = None


class ResourceOut(BaseModel):
    id: UUID
    project_id: UUID
    kind: str
    resource_type: str
    title: str
    description: str | None = None
    external_provider: str | None = None
    external_url: str | None = None
    share_scope: str
    is_pinned: bool
    current_version_id: UUID | None = None


class ResourceShareUpdate(BaseModel):
    share_scope: Literal["project", "lead_only", "shared_with_supervisor"] | None = None
    is_pinned: bool | None = None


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


@router.get("/projects/{project_id}/resources", response_model=list[ResourceOut])
def list_project_resources(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceOut]:
    role = require_project_role(db, project_id, user.user_id)
    stmt = (
        select(Resource)
        .where(Resource.project_id == project_id, Resource.archived_at.is_(None))
        .order_by(Resource.is_pinned.desc(), Resource.updated_at.desc())
    )
    rows = db.execute(stmt).scalars().all()
    return [
        ResourceOut(
            id=r.id,
            project_id=r.project_id,
            kind=r.kind,
            resource_type=r.resource_type,
            title=r.title,
            description=r.description,
            external_provider=r.external_provider,
            external_url=r.external_url,
            share_scope=r.share_scope,
            is_pinned=r.is_pinned,
            current_version_id=r.current_version_id,
        )
        for r in rows
        if can_view_resource(role, r.share_scope)
    ]


@router.post("/projects/{project_id}/resources", response_model=ResourceOut, status_code=201)
def create_project_resource(
    project_id: UUID,
    body: ResourceCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ResourceOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    resource = Resource(
        project_id=project_id,
        kind=body.kind,
        resource_type=body.resource_type,
        title=body.title,
        description=body.description,
        external_provider=body.external_provider,
        external_url=body.external_url,
        share_scope=body.share_scope,
        is_pinned=body.is_pinned,
        created_by=user.user_id,
    )
    db.add(resource)
    db.flush()

    v1 = ResourceVersion(
        resource_id=resource.id,
        version_label=body.initial_version_label,
        is_pinned_version=True,
        parsed_preview=body.parsed_preview,
        created_by=user.user_id,
    )
    db.add(v1)
    db.flush()
    resource.current_version_id = v1.id
    db.commit()
    db.refresh(resource)
    return ResourceOut(
        id=resource.id,
        project_id=resource.project_id,
        kind=resource.kind,
        resource_type=resource.resource_type,
        title=resource.title,
        description=resource.description,
        external_provider=resource.external_provider,
        external_url=resource.external_url,
        share_scope=resource.share_scope,
        is_pinned=resource.is_pinned,
        current_version_id=resource.current_version_id,
    )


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
    if body.share_scope is not None:
        resource.share_scope = body.share_scope
    if body.is_pinned is not None:
        resource.is_pinned = body.is_pinned
    db.commit()
    db.refresh(resource)
    return ResourceOut(
        id=resource.id,
        project_id=resource.project_id,
        kind=resource.kind,
        resource_type=resource.resource_type,
        title=resource.title,
        description=resource.description,
        external_provider=resource.external_provider,
        external_url=resource.external_url,
        share_scope=resource.share_scope,
        is_pinned=resource.is_pinned,
        current_version_id=resource.current_version_id,
    )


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
