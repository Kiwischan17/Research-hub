from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session, require_project_role
from core.validation import validate_safe_http_url
from modules.m00_core.models import AuditLog, Project, ProjectMember, User, Workspace, WorkspaceMember
from modules.m02_workspace.models import Resource, ResourcePermission

router = APIRouter(tags=["M00 System Core"])


class UserProfileOut(BaseModel):
    id: UUID
    email: str
    full_name: str
    avatar_url: str | None = None
    is_system_admin: bool


class UserSyncIn(BaseModel):
    full_name: str | None = None
    avatar_url: str | None = None


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    description: str | None = None


class WorkspaceOut(BaseModel):
    id: UUID
    name: str
    slug: str
    description: str | None = None
    my_role: str


class WorkspaceMemberAdd(BaseModel):
    email: str
    role: Literal["owner", "member"] = "member"


class ProjectCreate(BaseModel):
    workspace_id: UUID | None = None
    title: str = Field(min_length=2, max_length=160)
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    description: str | None = None


class ProjectOut(BaseModel):
    id: UUID
    workspace_id: UUID | None
    title: str
    slug: str
    description: str | None = None
    status: str
    my_role: str


class ProjectMemberOut(BaseModel):
    user_id: UUID
    email: str
    full_name: str
    role: str


class ProjectMemberUpsert(BaseModel):
    email: str
    role: Literal["lead", "member", "supervisor", "viewer"] = "member"


def _ensure_user_row(db: Session, auth_user: AuthenticatedUser, full_name: str | None = None, avatar_url: str | None = None) -> User:
    user = db.get(User, auth_user.user_id)
    if user is None:
        email = auth_user.email or f"{auth_user.user_id}@unknown.local"
        display = full_name or (email.split("@")[0] if "@" in email else "Researcher")
        # /me and /auth/sync can arrive concurrently on a first login.
        # Only conflict on the verified subject ID is safe to ignore; do not
        # adopt any existing row with the same email and a different ID.
        db.execute(
            insert(User)
            .values(id=auth_user.user_id, email=email, full_name=display, avatar_url=avatar_url)
            .on_conflict_do_nothing(index_elements=[User.id])
        )
        user = db.get(User, auth_user.user_id)
        if user is None:
            raise ProblemDetailException(500, "Profile Creation Failed", "Không khởi tạo được hồ sơ.")
    if full_name:
        user.full_name = full_name
    if avatar_url is not None:
        user.avatar_url = avatar_url
    return user


def _record_audit(
    db: Session,
    actor_id: UUID,
    action: str,
    target_type: str,
    target_id: UUID | None = None,
    workspace_id: UUID | None = None,
    project_id: UUID | None = None,
    metadata: dict | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            workspace_id=workspace_id,
            project_id=project_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            metadata_json=metadata or {},
        )
    )


@router.get("/me", response_model=UserProfileOut)
def get_me(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> UserProfileOut:
    user = _ensure_user_row(db, auth_user)
    db.commit()
    db.refresh(user)
    return UserProfileOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        avatar_url=user.avatar_url,
        is_system_admin=user.is_system_admin,
    )


@router.post("/auth/sync", response_model=UserProfileOut)
def sync_user_profile(
    body: UserSyncIn,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> UserProfileOut:
    safe_avatar = validate_safe_http_url(body.avatar_url, field_name="avatar_url", allow_relative_static=True)
    user = _ensure_user_row(db, auth_user, full_name=body.full_name, avatar_url=safe_avatar if body.avatar_url is not None else None)
    db.commit()
    db.refresh(user)
    return UserProfileOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        avatar_url=user.avatar_url,
        is_system_admin=user.is_system_admin,
    )


@router.get("/workspaces", response_model=list[WorkspaceOut])
def list_my_workspaces(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[WorkspaceOut]:
    stmt = (
        select(Workspace, WorkspaceMember.role)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == auth_user.user_id, Workspace.archived_at.is_(None))
        .order_by(Workspace.created_at.desc())
    )
    rows = db.execute(stmt).all()
    return [
        WorkspaceOut(id=ws.id, name=ws.name, slug=ws.slug, description=ws.description, my_role=role)
        for ws, role in rows
    ]


@router.post("/workspaces", response_model=WorkspaceOut, status_code=201)
def create_workspace(
    body: WorkspaceCreate,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> WorkspaceOut:
    _ensure_user_row(db, auth_user)
    existing = db.execute(select(Workspace.id).where(Workspace.slug == body.slug)).scalar_one_or_none()
    if existing is not None:
        raise ProblemDetailException(409, "Conflict", f"Workspace slug '{body.slug}' already exists.")

    ws = Workspace(name=body.name, slug=body.slug, description=body.description, owner_id=auth_user.user_id)
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=auth_user.user_id, role="owner"))
    _record_audit(db, auth_user.user_id, "workspace.created", "workspace", ws.id, workspace_id=ws.id)
    db.commit()
    db.refresh(ws)
    return WorkspaceOut(id=ws.id, name=ws.name, slug=ws.slug, description=ws.description, my_role="owner")


@router.post("/workspaces/{workspace_id}/members", status_code=201)
def add_workspace_member(
    workspace_id: UUID,
    body: WorkspaceMemberAdd,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    caller_role = db.execute(
        select(WorkspaceMember.role).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == auth_user.user_id,
        )
    ).scalar_one_or_none()
    if caller_role != "owner":
        raise ProblemDetailException(403, "Forbidden", "Only workspace owners can invite members.")

    target = db.execute(select(User).where(User.email == body.email)).scalar_one_or_none()
    if target is None:
        raise ProblemDetailException(404, "User Not Found", "User must sign in at least once or be invited via Supabase Auth.")

    existing = db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == target.id,
        )
    ).scalar_one_or_none()
    if existing:
        existing.role = body.role
    else:
        db.add(WorkspaceMember(workspace_id=workspace_id, user_id=target.id, role=body.role))
    _record_audit(
        db,
        auth_user.user_id,
        "workspace.member_upserted",
        "user",
        target.id,
        workspace_id=workspace_id,
        metadata={"role": body.role},
    )
    db.commit()
    return {"workspace_id": str(workspace_id), "user_id": str(target.id), "role": body.role}


@router.get("/workspaces/{workspace_id}/members", response_model=list[ProjectMemberOut])
def list_workspace_members(
    workspace_id: UUID,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ProjectMemberOut]:
    membership = db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == auth_user.user_id,
        )
    ).scalar_one_or_none()
    if membership is None:
        raise ProblemDetailException(403, "Forbidden", "You are not a member of this workspace.")
    rows = db.execute(
        select(WorkspaceMember, User)
        .join(User, User.id == WorkspaceMember.user_id)
        .where(WorkspaceMember.workspace_id == workspace_id)
        .order_by(User.full_name.asc())
    ).all()
    return [
        ProjectMemberOut(user_id=u.id, email=u.email, full_name=u.full_name, avatar_url=u.avatar_url, role=wm.role)
        for wm, u in rows
    ]


@router.delete("/workspaces/{workspace_id}/members/{member_user_id}", status_code=204)
def remove_workspace_member(
    workspace_id: UUID,
    member_user_id: UUID,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> None:
    actor = db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == auth_user.user_id,
        )
    ).scalar_one_or_none()
    if actor is None or actor.role != "owner":
        raise ProblemDetailException(403, "Forbidden", "Only workspace owners can remove workspace members.")
    target = db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == member_user_id,
        )
    ).scalar_one_or_none()
    if target is None:
        raise ProblemDetailException(404, "Member Not Found", "User is not a member of this workspace.")
    if target.role == "owner":
        owner_count = len(
            db.execute(
                select(WorkspaceMember.user_id).where(
                    WorkspaceMember.workspace_id == workspace_id,
                    WorkspaceMember.role == "owner",
                )
            ).all()
        )
        if owner_count <= 1:
            raise ProblemDetailException(409, "Conflict", "Cannot remove the last workspace owner.")
    db.delete(target)
    _record_audit(db, auth_user.user_id, "workspace.member_removed", "user", member_user_id, workspace_id=workspace_id)
    db.commit()


@router.get("/projects", response_model=list[ProjectOut])
def list_my_projects(
    workspace_id: UUID | None = None,
    standalone: bool = False,
    include_archived: bool = False,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ProjectOut]:
    stmt = (
        select(Project, ProjectMember.role)
        .join(ProjectMember, ProjectMember.project_id == Project.id)
        .where(ProjectMember.user_id == auth_user.user_id)
    )
    if not include_archived:
        stmt = stmt.where(Project.archived_at.is_(None))
    if standalone:
        stmt = stmt.where(Project.workspace_id.is_(None))
    elif workspace_id is not None:
        stmt = stmt.where(Project.workspace_id == workspace_id)

    rows = db.execute(stmt.order_by(Project.created_at.desc())).all()
    return [
        ProjectOut(
            id=p.id,
            workspace_id=p.workspace_id,
            title=p.title,
            slug=p.slug,
            description=p.description,
            status=p.status,
            my_role=role,
        )
        for p, role in rows
    ]


@router.post("/projects", response_model=ProjectOut, status_code=201)
def create_project(
    body: ProjectCreate,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ProjectOut:
    _ensure_user_row(db, auth_user)
    if body.workspace_id is not None:
        ws_role = db.execute(
            select(WorkspaceMember.role).where(
                WorkspaceMember.workspace_id == body.workspace_id,
                WorkspaceMember.user_id == auth_user.user_id,
            )
        ).scalar_one_or_none()
        if ws_role is None:
            raise ProblemDetailException(403, "Forbidden", "You must belong to the workspace to create a project in it.")

    project = Project(
        workspace_id=body.workspace_id,
        title=body.title,
        slug=body.slug,
        description=body.description,
        created_by=auth_user.user_id,
    )
    db.add(project)
    db.flush()
    db.add(ProjectMember(project_id=project.id, user_id=auth_user.user_id, role="lead", invited_by=auth_user.user_id))
    _record_audit(
        db,
        auth_user.user_id,
        "project.created",
        "project",
        project.id,
        workspace_id=project.workspace_id,
        project_id=project.id,
    )
    db.commit()
    db.refresh(project)
    return ProjectOut(
        id=project.id,
        workspace_id=project.workspace_id,
        title=project.title,
        slug=project.slug,
        description=project.description,
        status=project.status,
        my_role="lead",
    )


@router.get("/projects/{project_id}/members", response_model=list[ProjectMemberOut])
def list_project_members(
    project_id: UUID,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ProjectMemberOut]:
    require_project_role(db, project_id, auth_user.user_id)
    stmt = (
        select(User, ProjectMember.role)
        .join(ProjectMember, ProjectMember.user_id == User.id)
        .where(ProjectMember.project_id == project_id)
    )
    rows = db.execute(stmt).all()
    return [ProjectMemberOut(user_id=u.id, email=u.email, full_name=u.full_name, role=role) for u, role in rows]


@router.post("/projects/{project_id}/members", response_model=ProjectMemberOut, status_code=201)
def upsert_project_member(
    project_id: UUID,
    body: ProjectMemberUpsert,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ProjectMemberOut:
    require_project_role(db, project_id, auth_user.user_id, allowed_roles=("lead",))
    target = db.execute(select(User).where(User.email == body.email)).scalar_one_or_none()
    if target is None:
        raise ProblemDetailException(404, "User Not Found", "Target user has not signed in to ResearchOS yet.")

    existing = db.execute(
        select(ProjectMember).where(ProjectMember.project_id == project_id, ProjectMember.user_id == target.id)
    ).scalar_one_or_none()
    if existing:
        existing.role = body.role
    else:
        db.add(ProjectMember(project_id=project_id, user_id=target.id, role=body.role, invited_by=auth_user.user_id))

    _record_audit(
        db,
        auth_user.user_id,
        "project.member_upserted",
        "user",
        target.id,
        project_id=project_id,
        metadata={"role": body.role},
    )
    db.commit()
    return ProjectMemberOut(user_id=target.id, email=target.email, full_name=target.full_name, role=body.role)


@router.delete("/projects/{project_id}/members/{member_user_id}", status_code=204)
def remove_project_member(
    project_id: UUID,
    member_user_id: UUID,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> None:
    require_project_role(db, project_id, auth_user.user_id, allowed_roles=("lead",))
    target_member = db.execute(
        select(ProjectMember).where(ProjectMember.project_id == project_id, ProjectMember.user_id == member_user_id)
    ).scalar_one_or_none()
    if target_member is None:
        raise ProblemDetailException(404, "Member Not Found", "User is not a member of this project.")

    if target_member.role == "lead":
        lead_count = len(
            db.execute(
                select(ProjectMember.user_id).where(ProjectMember.project_id == project_id, ProjectMember.role == "lead")
            ).all()
        )
        if lead_count <= 1:
            raise ProblemDetailException(409, "Conflict", "Cannot remove the last project lead.")

    db.delete(target_member)
    now = datetime.now(timezone.utc)
    proj_res_ids = db.execute(select(Resource.id).where(Resource.project_id == project_id)).scalars().all()
    if proj_res_ids:
        perms = db.execute(
            select(ResourcePermission).where(
                ResourcePermission.resource_id.in_(proj_res_ids),
                ResourcePermission.user_id == member_user_id,
                ResourcePermission.revoked_at.is_(None),
            )
        ).scalars().all()
        for perm in perms:
            perm.revoked_at = now
    _record_audit(db, auth_user.user_id, "project.member_removed", "user", member_user_id, project_id=project_id)
    db.commit()


class ProjectMemberRoleUpdateIn(BaseModel):
    role: Literal["lead", "member", "supervisor", "viewer"]


@router.patch("/projects/{project_id}/members/{member_user_id}", response_model=ProjectMemberOut)
def update_project_member_role(
    project_id: UUID,
    member_user_id: UUID,
    body: ProjectMemberRoleUpdateIn,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ProjectMemberOut:
    require_project_role(db, project_id, auth_user.user_id, allowed_roles=("lead",))
    target_member = db.execute(
        select(ProjectMember).where(ProjectMember.project_id == project_id, ProjectMember.user_id == member_user_id)
    ).scalar_one_or_none()
    if target_member is None:
        raise ProblemDetailException(404, "Member Not Found", "User is not a member of this project.")
    if target_member.role == "lead" and body.role != "lead":
        lead_count = len(
            db.execute(
                select(ProjectMember.user_id).where(ProjectMember.project_id == project_id, ProjectMember.role == "lead")
            ).all()
        )
        if lead_count <= 1:
            raise ProblemDetailException(409, "Conflict", "Cannot demote the last project lead.")
    target_member.role = body.role
    target_user = db.get(User, member_user_id)
    _record_audit(
        db,
        auth_user.user_id,
        "project.member_role_updated",
        "user",
        member_user_id,
        project_id=project_id,
        metadata={"role": body.role},
    )
    db.commit()
    return ProjectMemberOut(
        user_id=member_user_id,
        email=target_user.email if target_user else "",
        full_name=target_user.full_name if target_user else "Member",
        avatar_url=target_user.avatar_url if target_user else None,
        role=target_member.role,
    )


class ProjectUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = None
    status: Literal["active", "paused", "completed", "archived"] | None = None


@router.patch("/projects/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: UUID,
    body: ProjectUpdateIn,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ProjectOut:
    require_project_role(db, project_id, auth_user.user_id, allowed_roles=("lead",))
    project = db.get(Project, project_id)
    if project is None:
        raise ProblemDetailException(404, "Not Found", "Project not found.")
    if body.title is not None:
        project.title = body.title
    if "description" in body.model_fields_set:
        project.description = body.description
    if body.status is not None:
        project.status = body.status
        project.archived_at = datetime.now(timezone.utc) if body.status == "archived" else None
    _record_audit(db, auth_user.user_id, "project.updated", "project", project.id, project_id=project.id)
    db.commit()
    db.refresh(project)
    return ProjectOut(
        id=project.id,
        workspace_id=project.workspace_id,
        title=project.title,
        slug=project.slug,
        description=project.description,
        status=project.status,
        my_role="lead",
    )


@router.patch("/projects/{project_id}/archive", response_model=ProjectOut)
def archive_project(
    project_id: UUID,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ProjectOut:
    require_project_role(db, project_id, auth_user.user_id, allowed_roles=("lead",))
    project = db.get(Project, project_id)
    if project is None:
        raise ProblemDetailException(404, "Not Found", "Project not found.")
    project.status = "archived"
    project.archived_at = datetime.now(timezone.utc)
    _record_audit(db, auth_user.user_id, "project.archived", "project", project.id, project_id=project.id)
    db.commit()
    db.refresh(project)
    return ProjectOut(
        id=project.id,
        workspace_id=project.workspace_id,
        title=project.title,
        slug=project.slug,
        description=project.description,
        status=project.status,
        my_role="lead",
    )
