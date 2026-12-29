from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session, require_project_role
from modules.m00_core.models import ProjectMember
from modules.m02_workspace.federated_service import (
    grant_resource_permission,
    resolve_resource_access,
    revoke_source_permissions,
)
from modules.m02_workspace.models import Resource, ResourceLink, ResourceVersion
from modules.m03_management.models import Milestone, Task, TaskChecklist

router = APIRouter(tags=["M03 Research Management"])


class MilestoneCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    description: str | None = None
    due_at: datetime | None = None


class MilestoneOut(BaseModel):
    id: UUID
    project_id: UUID
    title: str
    description: str | None = None
    due_at: datetime | None = None
    status: str


class TaskCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str | None = None
    milestone_id: UUID | None = None
    source_comment_id: UUID | None = None
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    size: Literal["XS", "S", "M", "L", "XL"] | None = None
    assignee_id: UUID | None = None
    due_at: datetime | None = None
    input_resource_ids: list[UUID] = Field(default_factory=list)


class TaskUpdate(BaseModel):
    status: Literal["todo", "in_progress", "in_review", "done", "blocked", "cancelled"] | None = None
    priority: Literal["low", "medium", "high", "urgent"] | None = None
    size: Literal["XS", "S", "M", "L", "XL"] | None = None
    assignee_id: UUID | None = None
    due_at: datetime | None = None


class TaskLinkedResourceOut(BaseModel):
    link_id: UUID
    resource_id: UUID
    title: str
    resource_type: str
    relation: str
    storage_provider: str = "researchos"
    external_url: str | None = None
    availability_status: str = "available"
    submission_state: str | None = None


class TaskAttachResourceIn(BaseModel):
    resource_id: UUID
    relation: Literal["input", "deliverable"] = "input"
    submission_state: Literal["draft", "submitted"] = "draft"


class TaskOut(BaseModel):
    id: UUID
    project_id: UUID
    milestone_id: UUID | None = None
    source_comment_id: UUID | None = None
    title: str
    description: str | None = None
    status: str
    priority: str
    size: str | None = None
    assignee_id: UUID | None = None
    due_at: datetime | None = None
    is_overdue: bool
    input_resources: list[TaskLinkedResourceOut] = Field(default_factory=list)
    deliverable_resources: list[TaskLinkedResourceOut] = Field(default_factory=list)


def _to_task_out(task: Task, db: Session | None = None, user_id: UUID | None = None) -> TaskOut:
    now = datetime.now(timezone.utc)
    is_overdue = bool(
        task.due_at is not None
        and task.due_at < now
        and task.status not in ("done", "cancelled")
    )
    input_resources: list[TaskLinkedResourceOut] = []
    deliverable_resources: list[TaskLinkedResourceOut] = []
    if db is not None and user_id is not None:
        links = db.execute(
            select(ResourceLink).where(
                ResourceLink.source_type == "task",
                ResourceLink.source_id == task.id,
                ResourceLink.target_type == "resource",
            )
        ).scalars().all()
        for lnk in links:
            res = db.get(Resource, lnk.target_id)
            if res is None or res.archived_at is not None:
                continue
            can_view, *_ = resolve_resource_access(db, res, user_id)
            if not can_view:
                continue
            ver = db.get(ResourceVersion, res.current_version_id) if res.current_version_id else None
            item = TaskLinkedResourceOut(
                link_id=lnk.id,
                resource_id=res.id,
                title=res.title,
                resource_type=res.resource_type,
                relation=lnk.relation,
                storage_provider=res.storage_provider,
                external_url=res.external_url,
                availability_status=res.availability_status,
                submission_state=ver.submission_state if ver else None,
            )
            if lnk.relation == "deliverable":
                deliverable_resources.append(item)
            else:
                input_resources.append(item)

    return TaskOut(
        id=task.id,
        project_id=task.project_id,
        milestone_id=task.milestone_id,
        source_comment_id=task.source_comment_id,
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        size=task.size,
        assignee_id=task.assignee_id,
        due_at=task.due_at,
        is_overdue=is_overdue,
        input_resources=input_resources,
        deliverable_resources=deliverable_resources,
    )


@router.get("/projects/{project_id}/milestones", response_model=list[MilestoneOut])
def list_milestones(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[MilestoneOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(select(Milestone).where(Milestone.project_id == project_id).order_by(Milestone.due_at.asc().nullslast())).scalars().all()
    return [
        MilestoneOut(id=m.id, project_id=m.project_id, title=m.title, description=m.description, due_at=m.due_at, status=m.status)
        for m in rows
    ]


@router.post("/projects/{project_id}/milestones", response_model=MilestoneOut, status_code=201)
def create_milestone(
    project_id: UUID,
    body: MilestoneCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> MilestoneOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    ms = Milestone(
        project_id=project_id,
        title=body.title,
        description=body.description,
        due_at=body.due_at,
        created_by=user.user_id,
    )
    db.add(ms)
    db.commit()
    db.refresh(ms)
    return MilestoneOut(id=ms.id, project_id=ms.project_id, title=ms.title, description=ms.description, due_at=ms.due_at, status=ms.status)


@router.get("/projects/{project_id}/tasks", response_model=list[TaskOut])
def list_project_tasks(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[TaskOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(select(Task).where(Task.project_id == project_id).order_by(Task.created_at.desc())).scalars().all()
    return [_to_task_out(t, db, user.user_id) for t in rows]


@router.post("/projects/{project_id}/tasks", response_model=TaskOut, status_code=201)
def create_project_task(
    project_id: UUID,
    body: TaskCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> TaskOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = Task(
        project_id=project_id,
        milestone_id=body.milestone_id,
        source_comment_id=body.source_comment_id,
        title=body.title,
        description=body.description,
        priority=body.priority,
        size=body.size,
        assignee_id=body.assignee_id,
        due_at=body.due_at,
        created_by=user.user_id,
    )
    db.add(task)
    db.flush()

    for rid in body.input_resource_ids:
        res = db.get(Resource, rid)
        if res is None or res.archived_at is not None:
            continue
        can_view, *_ = resolve_resource_access(db, res, user.user_id)
        if not can_view:
            continue
        db.add(
            ResourceLink(
                project_id=project_id,
                source_type="task",
                source_id=task.id,
                target_type="resource",
                target_id=res.id,
                relation="input",
                created_by=user.user_id,
            )
        )
        if task.assignee_id is not None:
            grant_resource_permission(
                db,
                resource_id=res.id,
                user_id=task.assignee_id,
                permission="view",
                grant_source="task_assignee",
                source_entity_id=task.id,
                granted_by=user.user_id,
            )

    db.commit()
    db.refresh(task)
    return _to_task_out(task, db, user.user_id)


class ChecklistItemCreate(BaseModel):
    label: str = Field(min_length=1, max_length=200)


class ChecklistItemUpdate(BaseModel):
    is_done: bool


class ChecklistItemOut(BaseModel):
    id: UUID
    task_id: UUID
    label: str
    is_done: bool


@router.get("/projects/{project_id}/tasks/{task_id}/checklists", response_model=list[ChecklistItemOut])
def list_task_checklists(
    project_id: UUID,
    task_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ChecklistItemOut]:
    require_project_role(db, project_id, user.user_id)
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    rows = db.execute(select(TaskChecklist).where(TaskChecklist.task_id == task_id).order_by(TaskChecklist.sort_order.asc())).scalars().all()
    return [ChecklistItemOut(id=c.id, task_id=c.task_id, label=c.label, is_done=c.is_done) for c in rows]


@router.post("/projects/{project_id}/tasks/{task_id}/checklists", response_model=ChecklistItemOut, status_code=201)
def create_task_checklist(
    project_id: UUID,
    task_id: UUID,
    body: ChecklistItemCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ChecklistItemOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    item = TaskChecklist(task_id=task_id, label=body.label)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ChecklistItemOut(id=item.id, task_id=item.task_id, label=item.label, is_done=item.is_done)


@router.patch("/projects/{project_id}/tasks/{task_id}/checklists/{item_id}", response_model=ChecklistItemOut)
def toggle_task_checklist(
    project_id: UUID,
    task_id: UUID,
    item_id: UUID,
    body: ChecklistItemUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ChecklistItemOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    item = db.get(TaskChecklist, item_id)
    if task is None or task.project_id != project_id or item is None or item.task_id != task_id:
        raise ProblemDetailException(404, "Not Found", "Checklist item not found.")
    item.is_done = body.is_done
    db.commit()
    db.refresh(item)
    return ChecklistItemOut(id=item.id, task_id=item.task_id, label=item.label, is_done=item.is_done)


@router.patch("/projects/{project_id}/tasks/{task_id}", response_model=TaskOut)
def update_project_task(
    project_id: UUID,
    task_id: UUID,
    body: TaskUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> TaskOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")

    old_assignee = task.assignee_id
    if body.status is not None:
        task.status = body.status
        task.completed_at = datetime.now(timezone.utc) if body.status == "done" else None
    if body.priority is not None:
        task.priority = body.priority
    if body.size is not None:
        task.size = body.size
    if body.assignee_id is not None:
        task.assignee_id = body.assignee_id
        if old_assignee != body.assignee_id:
            if old_assignee is not None:
                revoke_source_permissions(
                    db,
                    source_entity_id=task.id,
                    grant_source="task_assignee",
                    revoked_by=user.user_id,
                    user_id=old_assignee,
                )
            input_links = db.execute(
                select(ResourceLink).where(
                    ResourceLink.source_type == "task",
                    ResourceLink.source_id == task.id,
                    ResourceLink.target_type == "resource",
                    ResourceLink.relation == "input",
                )
            ).scalars().all()
            for lnk in input_links:
                grant_resource_permission(
                    db,
                    resource_id=lnk.target_id,
                    user_id=body.assignee_id,
                    permission="view",
                    grant_source="task_assignee",
                    source_entity_id=task.id,
                    granted_by=user.user_id,
                )
    if body.due_at is not None:
        task.due_at = body.due_at

    db.commit()
    db.refresh(task)
    return _to_task_out(task, db, user.user_id)


@router.post("/projects/{project_id}/tasks/{task_id}/resources", response_model=TaskOut)
def attach_task_resource(
    project_id: UUID,
    task_id: UUID,
    body: TaskAttachResourceIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> TaskOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    res = db.get(Resource, body.resource_id)
    if res is None or res.archived_at is not None:
        raise ProblemDetailException(404, "Not Found", "Resource not found.")
    can_view, *_ = resolve_resource_access(db, res, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this resource.")

    existing = db.execute(
        select(ResourceLink).where(
            ResourceLink.source_type == "task",
            ResourceLink.source_id == task.id,
            ResourceLink.target_type == "resource",
            ResourceLink.target_id == res.id,
            ResourceLink.relation == body.relation,
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(
            ResourceLink(
                project_id=project_id,
                source_type="task",
                source_id=task.id,
                target_type="resource",
                target_id=res.id,
                relation=body.relation,
                created_by=user.user_id,
            )
        )

    if body.relation == "input" and task.assignee_id is not None:
        grant_resource_permission(
            db,
            resource_id=res.id,
            user_id=task.assignee_id,
            permission="view",
            grant_source="task_assignee",
            source_entity_id=task.id,
            granted_by=user.user_id,
        )
    elif body.relation == "deliverable":
        if res.current_version_id:
            ver = db.get(ResourceVersion, res.current_version_id)
            if ver is not None:
                ver.submission_state = body.submission_state
        if body.submission_state == "submitted":
            # Grant view access to project leads (reviewers) without auto-completing task
            lead_ids = db.execute(
                select(ProjectMember.user_id).where(
                    ProjectMember.project_id == project_id,
                    ProjectMember.role == "lead",
                )
            ).scalars().all()
            for lid in lead_ids:
                grant_resource_permission(
                    db,
                    resource_id=res.id,
                    user_id=lid,
                    permission="view",
                    grant_source="review_request",
                    source_entity_id=task.id,
                    granted_by=user.user_id,
                )

    db.commit()
    db.refresh(task)
    return _to_task_out(task, db, user.user_id)


@router.delete("/projects/{project_id}/tasks/{task_id}/resources/{link_id}", response_model=TaskOut)
def detach_task_resource(
    project_id: UUID,
    task_id: UUID,
    link_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> TaskOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    link = db.get(ResourceLink, link_id)
    if task is None or task.project_id != project_id or link is None or link.source_id != task.id:
        raise ProblemDetailException(404, "Not Found", "Task resource link not found.")
    if link.relation == "input":
        revoke_source_permissions(
            db,
            source_entity_id=task.id,
            grant_source="task_assignee",
            revoked_by=user.user_id,
            resource_id=link.target_id,
        )
    # Unlinking NEVER deletes the underlying source resource
    db.delete(link)
    db.commit()
    db.refresh(task)
    return _to_task_out(task, db, user.user_id)


class ChecklistItemCreate(BaseModel):
    label: str = Field(min_length=1, max_length=200)


class ChecklistItemUpdate(BaseModel):
    is_done: bool


class ChecklistItemOut(BaseModel):
    id: UUID
    task_id: UUID
    label: str
    is_done: bool


@router.get("/projects/{project_id}/tasks/{task_id}/checklists", response_model=list[ChecklistItemOut])
def list_task_checklists(
    project_id: UUID,
    task_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[ChecklistItemOut]:
    require_project_role(db, project_id, user.user_id)
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    rows = db.execute(select(TaskChecklist).where(TaskChecklist.task_id == task_id).order_by(TaskChecklist.sort_order.asc())).scalars().all()
    return [ChecklistItemOut(id=c.id, task_id=c.task_id, label=c.label, is_done=c.is_done) for c in rows]


@router.post("/projects/{project_id}/tasks/{task_id}/checklists", response_model=ChecklistItemOut, status_code=201)
def create_task_checklist(
    project_id: UUID,
    task_id: UUID,
    body: ChecklistItemCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ChecklistItemOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    item = TaskChecklist(task_id=task_id, label=body.label)
    db.add(item)
    db.commit()
    db.refresh(item)
    return ChecklistItemOut(id=item.id, task_id=item.task_id, label=item.label, is_done=item.is_done)


@router.patch("/projects/{project_id}/tasks/{task_id}/checklists/{item_id}", response_model=ChecklistItemOut)
def toggle_task_checklist(
    project_id: UUID,
    task_id: UUID,
    item_id: UUID,
    body: ChecklistItemUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> ChecklistItemOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    item = db.get(TaskChecklist, item_id)
    if task is None or task.project_id != project_id or item is None or item.task_id != task_id:
        raise ProblemDetailException(404, "Not Found", "Checklist item not found.")
    item.is_done = body.is_done
    db.commit()
    db.refresh(item)
    return ChecklistItemOut(id=item.id, task_id=item.task_id, label=item.label, is_done=item.is_done)
