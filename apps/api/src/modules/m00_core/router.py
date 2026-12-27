from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.security import AuthenticatedUser, get_current_user, get_db_session
from modules.m00_core.models import Project, ProjectMember, Workspace, WorkspaceMember

router = APIRouter(tags=["M00 System Core"])


class WorkspaceOut(BaseModel):
    id: UUID
    name: str
    slug: str
    description: str | None = None


class ProjectCreate(BaseModel):
    workspace_id: UUID | None = None
    title: str
    slug: str
    description: str | None = None


class ProjectOut(BaseModel):
    id: UUID
    workspace_id: UUID | None
    title: str
    slug: str
    description: str | None = None
    status: str


@router.get("/me")
def get_me(user: AuthenticatedUser = Depends(get_current_user)) -> dict:
    return {"user_id": str(user.user_id), "email": user.email}


@router.get("/workspaces", response_model=list[WorkspaceOut])
def list_my_workspaces(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[WorkspaceOut]:
    stmt = (
        select(Workspace)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user.user_id, Workspace.archived_at.is_(None))
    )
    rows = db.execute(stmt).scalars().all()
    return [WorkspaceOut(id=r.id, name=r.name, slug=r.slug, description=r.description) for r in rows]


@router.get("/projects", response_model=list[ProjectOut])
def list_my_projects(
    workspace_id: UUID | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ProjectOut]:
    stmt = (
        select(Project)
        .join(ProjectMember, ProjectMember.project_id == Project.id)
        .where(ProjectMember.user_id == user.user_id, Project.archived_at.is_(None))
    )
    if workspace_id is not None:
        stmt = stmt.where(Project.workspace_id == workspace_id)
    rows = db.execute(stmt).scalars().all()
    return [
        ProjectOut(
            id=r.id,
            workspace_id=r.workspace_id,
            title=r.title,
            slug=r.slug,
            description=r.description,
            status=r.status,
        )
        for r in rows
    ]


@router.post("/projects", response_model=ProjectOut, status_code=201)
def create_project(
    body: ProjectCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ProjectOut:
    project = Project(
        workspace_id=body.workspace_id,
        title=body.title,
        slug=body.slug,
        description=body.description,
        created_by=user.user_id,
    )
    db.add(project)
    db.flush()
    db.add(ProjectMember(project_id=project.id, user_id=user.user_id, role="lead", invited_by=user.user_id))
    db.commit()
    db.refresh(project)
    return ProjectOut(
        id=project.id,
        workspace_id=project.workspace_id,
        title=project.title,
        slug=project.slug,
        description=project.description,
        status=project.status,
    )
