from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.security import AuthenticatedUser, can_view_resource, get_current_user, get_db_session, require_project_role
from modules.m02_workspace.models import Resource

router = APIRouter(tags=["M02 Research Workspace"])


class ResourceCreate(BaseModel):
    kind: str = "resource"
    resource_type: str = "notebook"
    title: str
    description: str | None = None
    external_provider: str | None = None
    external_url: str | None = None
    share_scope: str = "project"
    is_pinned: bool = False


class ResourceOut(BaseModel):
    id: UUID
    project_id: UUID
    kind: str
    resource_type: str
    title: str
    share_scope: str
    is_pinned: bool


@router.get("/projects/{project_id}/resources", response_model=list[ResourceOut])
def list_project_resources(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ResourceOut]:
    role = require_project_role(db, project_id, user.user_id)
    stmt = select(Resource).where(Resource.project_id == project_id, Resource.archived_at.is_(None))
    rows = db.execute(stmt).scalars().all()
    return [
        ResourceOut(
            id=r.id,
            project_id=r.project_id,
            kind=r.kind,
            resource_type=r.resource_type,
            title=r.title,
            share_scope=r.share_scope,
            is_pinned=r.is_pinned,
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
    db.commit()
    db.refresh(resource)
    return ResourceOut(
        id=resource.id,
        project_id=resource.project_id,
        kind=resource.kind,
        resource_type=resource.resource_type,
        title=resource.title,
        share_scope=resource.share_scope,
        is_pinned=resource.is_pinned,
    )
