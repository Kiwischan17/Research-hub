from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session, require_project_role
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


class TaskUpdate(BaseModel):
    status: Literal["todo", "in_progress", "in_review", "done", "blocked", "cancelled"] | None = None
    priority: Literal["low", "medium", "high", "urgent"] | None = None
    size: Literal["XS", "S", "M", "L", "XL"] | None = None
    assignee_id: UUID | None = None
    due_at: datetime | None = None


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


def _to_task_out(task: Task) -> TaskOut:
    now = datetime.now(timezone.utc)
    is_overdue = bool(
        task.due_at is not None
        and task.due_at < now
        and task.status not in ("done", "cancelled")
    )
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
    return [_to_task_out(t) for t in rows]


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
    db.commit()
    db.refresh(task)
    return _to_task_out(task)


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

    if body.status is not None:
        task.status = body.status
        task.completed_at = datetime.now(timezone.utc) if body.status == "done" else None
    if body.priority is not None:
        task.priority = body.priority
    if body.size is not None:
        task.size = body.size
    if body.assignee_id is not None:
        task.assignee_id = body.assignee_id
    if body.due_at is not None:
        task.due_at = body.due_at

    db.commit()
    db.refresh(task)
    return _to_task_out(task)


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
