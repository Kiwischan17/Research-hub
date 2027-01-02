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
from modules.m05_notifications.models import Notification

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
    reviewer_id: UUID | None = None
    due_at: datetime | None = None
    input_resource_ids: list[UUID] = Field(default_factory=list)


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = None
    milestone_id: UUID | None = None
    status: Literal["todo", "in_progress", "in_review", "done", "blocked", "cancelled"] | None = None
    priority: Literal["low", "medium", "high", "urgent"] | None = None
    size: Literal["XS", "S", "M", "L", "XL"] | None = None
    assignee_id: UUID | None = None
    reviewer_id: UUID | None = None
    due_at: datetime | None = None
    is_archived: bool | None = None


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
    reviewer_id: UUID | None = None
    due_at: datetime | None = None
    is_overdue: bool
    is_archived: bool = False
    deleted_at: datetime | None = None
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
        reviewer_id=task.reviewer_id,
        due_at=task.due_at,
        is_overdue=is_overdue,
        is_archived=bool(task.is_archived),
        deleted_at=task.deleted_at,
        input_resources=input_resources,
        deliverable_resources=deliverable_resources,
    )


def _grant_task_linked_resources(
    db: Session,
    task: Task,
    target_user_id: UUID,
    grant_source: str,
    actor_id: UUID,
    *,
    include_submitted_deliverables: bool = False,
) -> None:
    links = db.execute(
        select(ResourceLink).where(
            ResourceLink.source_type == "task",
            ResourceLink.source_id == task.id,
            ResourceLink.target_type == "resource",
        )
    ).scalars().all()
    for lnk in links:
        if lnk.relation == "deliverable" and not include_submitted_deliverables:
            continue
        linked_res = db.get(Resource, lnk.target_id)
        if linked_res is None or linked_res.archived_at is not None:
            continue
        if lnk.relation == "deliverable":
            ver = db.get(ResourceVersion, linked_res.current_version_id) if linked_res.current_version_id else None
            if not ver or ver.submission_state != "submitted":
                continue
        _, _, _, can_share_linked, _ = resolve_resource_access(db, linked_res, actor_id)
        if not can_share_linked and linked_res.share_scope in ("private", "restricted", "lead_only"):
            continue
        grant_resource_permission(
            db,
            resource_id=lnk.target_id,
            user_id=target_user_id,
            permission="view",
            grant_source=grant_source,
            source_entity_id=task.id,
            granted_by=actor_id,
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


class MilestoneUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = None
    due_at: datetime | None = None
    status: Literal["planned", "in_progress", "completed", "missed"] | None = None


@router.patch("/projects/{project_id}/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    project_id: UUID,
    milestone_id: UUID,
    body: MilestoneUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> MilestoneOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead",))
    ms = db.get(Milestone, milestone_id)
    if ms is None or ms.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Milestone not found.")
    if body.title is not None:
        ms.title = body.title.strip()
    if "description" in body.model_fields_set:
        ms.description = body.description
    if "due_at" in body.model_fields_set:
        ms.due_at = body.due_at
    if body.status is not None:
        ms.status = body.status
    db.commit()
    db.refresh(ms)
    return MilestoneOut(id=ms.id, project_id=ms.project_id, title=ms.title, description=ms.description, due_at=ms.due_at, status=ms.status)


@router.delete("/projects/{project_id}/milestones/{milestone_id}", status_code=204)
def delete_milestone(
    project_id: UUID,
    milestone_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> None:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead",))
    ms = db.get(Milestone, milestone_id)
    if ms is None or ms.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Milestone not found.")
    linked_tasks = db.execute(select(Task).where(Task.milestone_id == ms.id)).scalars().all()
    for t in linked_tasks:
        t.milestone_id = None
    db.delete(ms)
    db.commit()


@router.get("/projects/{project_id}/tasks", response_model=list[TaskOut])
def list_project_tasks(
    project_id: UUID,
    include_archived: bool = False,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[TaskOut]:
    role = require_project_role(db, project_id, user.user_id)
    stmt = select(Task).where(Task.project_id == project_id)
    if not include_archived:
        stmt = stmt.where(Task.deleted_at.is_(None), Task.is_archived.is_(False))
    elif role != "lead":
        stmt = stmt.where(Task.deleted_at.is_(None))
    rows = db.execute(stmt.order_by(Task.created_at.desc())).scalars().all()
    return [_to_task_out(t, db, user.user_id) for t in rows]


@router.post("/projects/{project_id}/tasks", response_model=TaskOut, status_code=201)
def create_project_task(
    project_id: UUID,
    body: TaskCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> TaskOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    if body.assignee_id is not None:
        assignee_role = db.execute(
            select(ProjectMember.role).where(
                ProjectMember.project_id == project_id,
                ProjectMember.user_id == body.assignee_id,
            )
        ).scalar_one_or_none()
        if assignee_role not in ("lead", "member"):
            raise ProblemDetailException(422, "Invalid Assignee", "Assignee must be an active project lead or member.")
    if body.reviewer_id is not None:
        reviewer_role = db.execute(
            select(ProjectMember.role).where(
                ProjectMember.project_id == project_id,
                ProjectMember.user_id == body.reviewer_id,
            )
        ).scalar_one_or_none()
        if reviewer_role not in ("lead", "member", "supervisor"):
            raise ProblemDetailException(422, "Invalid Reviewer", "Reviewer must be an active project lead, member, or supervisor.")

    task = Task(
        project_id=project_id,
        milestone_id=body.milestone_id,
        source_comment_id=body.source_comment_id,
        title=body.title,
        description=body.description,
        priority=body.priority,
        size=body.size,
        assignee_id=body.assignee_id,
        reviewer_id=body.reviewer_id,
        due_at=body.due_at,
        created_by=user.user_id,
    )
    db.add(task)
    db.flush()

    for rid in body.input_resource_ids:
        res = db.get(Resource, rid)
        if res is None or res.archived_at is not None:
            continue
        if res.project_id != project_id and (res.owner_user_id or res.created_by) != user.user_id:
            raise ProblemDetailException(403, "Forbidden", "Cannot attach a resource belonging to another project.")
        can_view, _, _, can_share, _ = resolve_resource_access(db, res, user.user_id)
        if not can_view:
            raise ProblemDetailException(403, "Forbidden", "You do not have access to attach this resource.")
        if res.share_scope in ("private", "restricted", "lead_only") and not can_share:
            raise ProblemDetailException(403, "Forbidden", "You do not have permission to re-share this restricted resource.")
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
        if task.assignee_id is not None and can_share:
            grant_resource_permission(
                db,
                resource_id=res.id,
                user_id=task.assignee_id,
                permission="view",
                grant_source="task_assignee",
                source_entity_id=task.id,
                granted_by=user.user_id,
            )
        if task.reviewer_id is not None and can_share:
            grant_resource_permission(
                db,
                resource_id=res.id,
                user_id=task.reviewer_id,
                permission="view",
                grant_source="task_reviewer",
                source_entity_id=task.id,
                granted_by=user.user_id,
            )

    if task.assignee_id is not None and task.assignee_id != user.user_id:
        db.add(
            Notification(
                user_id=task.assignee_id,
                project_id=project_id,
                category="inbox_action",
                event_type="task_assigned",
                title=f"Bạn được giao nhiệm vụ: {task.title}",
                body=task.description,
                target_type="task",
                target_id=task.id,
            )
        )
    if task.reviewer_id is not None and task.reviewer_id != user.user_id and task.reviewer_id != task.assignee_id:
        db.add(
            Notification(
                user_id=task.reviewer_id,
                project_id=project_id,
                category="inbox_action",
                event_type="task_review_assigned",
                title=f"Bạn được phân công kiểm tra nhiệm vụ: {task.title}",
                body=task.description,
                target_type="task",
                target_id=task.id,
            )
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


@router.delete("/projects/{project_id}/tasks/{task_id}/checklists/{item_id}", status_code=204)
def delete_task_checklist(
    project_id: UUID,
    task_id: UUID,
    item_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> None:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    task = db.get(Task, task_id)
    item = db.get(TaskChecklist, item_id)
    if task is None or task.project_id != project_id or item is None or item.task_id != task_id:
        raise ProblemDetailException(404, "Not Found", "Checklist item not found.")
    db.delete(item)
    db.commit()


@router.patch("/projects/{project_id}/tasks/{task_id}", response_model=TaskOut)
def update_project_task(
    project_id: UUID,
    task_id: UUID,
    body: TaskUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> TaskOut:
    role = require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    if role == "supervisor":
        if task.reviewer_id != user.user_id or (body.model_fields_set - {"status"}):
            raise ProblemDetailException(403, "Forbidden", "Supervisor reviewer may only update review status on assigned tasks.")

    old_assignee = task.assignee_id
    old_reviewer = task.reviewer_id
    if body.title is not None:
        task.title = body.title
    if "description" in body.model_fields_set:
        task.description = body.description
    if "milestone_id" in body.model_fields_set:
        task.milestone_id = body.milestone_id
    if body.is_archived is not None:
        task.is_archived = body.is_archived
    if body.status is not None:
        old_status = task.status
        task.status = body.status
        task.completed_at = datetime.now(timezone.utc) if body.status == "done" else None
        if body.status == "cancelled":
            revoke_source_permissions(
                db,
                source_entity_id=task.id,
                grant_source="task_assignee",
                revoked_by=user.user_id,
            )
            revoke_source_permissions(
                db,
                source_entity_id=task.id,
                grant_source="task_reviewer",
                revoked_by=user.user_id,
            )
        elif body.status == "in_review" and old_status != "in_review":
            review_targets: list[UUID] = []
            if task.reviewer_id is not None:
                review_targets = [task.reviewer_id]
            else:
                review_targets = list(
                    db.execute(
                        select(ProjectMember.user_id).where(
                            ProjectMember.project_id == project_id,
                            ProjectMember.role == "lead",
                        )
                    ).scalars().all()
                )
            for rid in review_targets:
                if rid != user.user_id:
                    db.add(
                        Notification(
                            user_id=rid,
                            project_id=project_id,
                            category="inbox_action",
                            event_type="task_submitted_for_review",
                            title=f"Nhiệm vụ chờ kiểm tra: {task.title}",
                            body=task.description,
                            target_type="task",
                            target_id=task.id,
                        )
                    )
        elif body.status == "done" and old_status != "done":
            if task.assignee_id is not None and task.assignee_id != user.user_id:
                db.add(
                    Notification(
                        user_id=task.assignee_id,
                        project_id=project_id,
                        category="update",
                        event_type="task_completed",
                        title=f"Nhiệm vụ đã hoàn thành: {task.title}",
                        body=task.description,
                        target_type="task",
                        target_id=task.id,
                    )
                )
    if body.priority is not None:
        task.priority = body.priority
    if "size" in body.model_fields_set:
        task.size = body.size
    if "assignee_id" in body.model_fields_set:
        if body.assignee_id is not None:
            assignee_role = db.execute(
                select(ProjectMember.role).where(
                    ProjectMember.project_id == project_id,
                    ProjectMember.user_id == body.assignee_id,
                )
            ).scalar_one_or_none()
            if assignee_role not in ("lead", "member"):
                raise ProblemDetailException(422, "Invalid Assignee", "Assignee must be an active project lead or member.")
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
            if body.assignee_id is not None:
                _grant_task_linked_resources(db, task, body.assignee_id, "task_assignee", user.user_id)
                if body.assignee_id != user.user_id:
                    db.add(
                        Notification(
                            user_id=body.assignee_id,
                            project_id=project_id,
                            category="inbox_action",
                            event_type="task_assigned",
                            title=f"Bạn được giao nhiệm vụ: {task.title}",
                            body=task.description,
                            target_type="task",
                            target_id=task.id,
                        )
                    )
    if "reviewer_id" in body.model_fields_set:
        if body.reviewer_id is not None:
            reviewer_role = db.execute(
                select(ProjectMember.role).where(
                    ProjectMember.project_id == project_id,
                    ProjectMember.user_id == body.reviewer_id,
                )
            ).scalar_one_or_none()
            if reviewer_role not in ("lead", "member", "supervisor"):
                raise ProblemDetailException(422, "Invalid Reviewer", "Reviewer must be an active project lead, member, or supervisor.")
        task.reviewer_id = body.reviewer_id
        if old_reviewer != body.reviewer_id:
            if old_reviewer is not None:
                revoke_source_permissions(
                    db,
                    source_entity_id=task.id,
                    grant_source="task_reviewer",
                    revoked_by=user.user_id,
                    user_id=old_reviewer,
                )
            if body.reviewer_id is not None:
                _grant_task_linked_resources(
                    db,
                    task,
                    body.reviewer_id,
                    "task_reviewer",
                    user.user_id,
                    include_submitted_deliverables=True,
                )
                if body.reviewer_id != user.user_id:
                    db.add(
                        Notification(
                            user_id=body.reviewer_id,
                            project_id=project_id,
                            category="inbox_action",
                            event_type="task_review_assigned",
                            title=f"Bạn được phân công kiểm tra nhiệm vụ: {task.title}",
                            body=task.description,
                            target_type="task",
                            target_id=task.id,
                        )
                    )
    if "due_at" in body.model_fields_set:
        task.due_at = body.due_at

    db.commit()
    db.refresh(task)
    return _to_task_out(task, db, user.user_id)


@router.delete("/projects/{project_id}/tasks/{task_id}", status_code=204)
def delete_project_task(
    project_id: UUID,
    task_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> None:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead",))
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    now = datetime.now(timezone.utc)
    if task.deleted_at is None:
        task.deleted_at = now
    revoke_source_permissions(
        db,
        source_entity_id=task.id,
        grant_source="task_assignee",
        revoked_by=user.user_id,
    )
    revoke_source_permissions(
        db,
        source_entity_id=task.id,
        grant_source="task_reviewer",
        revoked_by=user.user_id,
    )
    notifs = db.execute(
        select(Notification).where(
            Notification.target_type == "task",
            Notification.target_id == task.id,
            Notification.resolved_at.is_(None),
        )
    ).scalars().all()
    for n in notifs:
        n.resolved_at = now
    db.commit()


@router.post("/projects/{project_id}/tasks/{task_id}/restore", response_model=TaskOut)
def restore_project_task(
    project_id: UUID,
    task_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> TaskOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead",))
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Task not found.")
    task.deleted_at = None
    task.is_archived = False
    if task.assignee_id is not None and task.status != "cancelled":
        _grant_task_linked_resources(db, task, task.assignee_id, "task_assignee", user.user_id)
    if task.reviewer_id is not None and task.status != "cancelled":
        _grant_task_linked_resources(
            db,
            task,
            task.reviewer_id,
            "task_reviewer",
            user.user_id,
            include_submitted_deliverables=True,
        )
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
    if res.project_id != project_id and (res.owner_user_id or res.created_by) != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Cannot attach a resource belonging to another project.")
    can_view, _, _, can_share, _ = resolve_resource_access(db, res, user.user_id)
    if not can_view:
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this resource.")
    if res.share_scope in ("private", "restricted", "lead_only") and not can_share:
        raise ProblemDetailException(403, "Forbidden", "You do not have permission to re-share this restricted resource.")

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

    if body.relation == "input" and can_share:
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
        if task.reviewer_id is not None:
            grant_resource_permission(
                db,
                resource_id=res.id,
                user_id=task.reviewer_id,
                permission="view",
                grant_source="task_reviewer",
                source_entity_id=task.id,
                granted_by=user.user_id,
            )
    elif body.relation == "deliverable":
        if res.current_version_id:
            ver = db.get(ResourceVersion, res.current_version_id)
            if ver is not None:
                ver.submission_state = body.submission_state
        if body.submission_state == "submitted":
            # Grant view access to project leads and assigned reviewer without auto-completing task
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
            if task.reviewer_id is not None:
                grant_resource_permission(
                    db,
                    resource_id=res.id,
                    user_id=task.reviewer_id,
                    permission="view",
                    grant_source="task_reviewer",
                    source_entity_id=task.id,
                    granted_by=user.user_id,
                )
                if task.reviewer_id != user.user_id:
                    db.add(
                        Notification(
                            user_id=task.reviewer_id,
                            project_id=project_id,
                            category="inbox_action",
                            event_type="task_submitted_for_review",
                            title=f"Có kết quả cần kiểm tra: {task.title}",
                            body=res.title,
                            target_type="task",
                            target_id=task.id,
                        )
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
        revoke_source_permissions(
            db,
            source_entity_id=task.id,
            grant_source="task_reviewer",
            revoked_by=user.user_id,
            resource_id=link.target_id,
        )
    # Unlinking NEVER deletes the underlying source resource
    db.delete(link)
    db.commit()
    db.refresh(task)
    return _to_task_out(task, db, user.user_id)
