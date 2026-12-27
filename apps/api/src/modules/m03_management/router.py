from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.security import AuthenticatedUser, get_current_user, get_db_session, require_project_role
from modules.m03_management.models import Task

router = APIRouter(tags=["M03 Research Management"])


class TaskCreate(BaseModel):
    title: str
    description: str | None = None
    priority: str = "medium"
    size: str | None = None
    assignee_id: UUID | None = None
    due_at: datetime | None = None


class TaskOut(BaseModel):
    id: UUID
    project_id: UUID
    title: str
    status: str
    priority: str
    size: str | None = None
    assignee_id: UUID | None = None


@router.get("/projects/{project_id}/tasks", response_model=list[TaskOut])
def list_project_tasks(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[TaskOut]:
    require_project_role(db, project_id, user.user_id)
    stmt = select(Task).where(Task.project_id == project_id)
    rows = db.execute(stmt).scalars().all()
    return [
        TaskOut(
            id=r.id,
            project_id=r.project_id,
            title=r.title,
            status=r.status,
            priority=r.priority,
            size=r.size,
            assignee_id=r.assignee_id,
        )
        for r in rows
    ]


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
    return TaskOut(
        id=task.id,
        project_id=task.project_id,
        title=task.title,
        status=task.status,
        priority=task.priority,
        size=task.size,
        assignee_id=task.assignee_id,
    )
