from datetime import datetime, time, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session
from modules.m05_notifications.models import Notification, NotificationPreference

router = APIRouter(tags=["M05 Notification Center"])


class NotificationOut(BaseModel):
    id: UUID
    project_id: UUID | None = None
    category: str
    event_type: str
    title: str
    body: str | None = None
    target_type: str | None = None
    target_id: UUID | None = None
    read_at: datetime | None = None
    resolved_at: datetime | None = None
    created_at: datetime


class NotificationPrefInOut(BaseModel):
    email_enabled: bool = True
    push_enabled: bool = False
    digest_frequency: Literal["realtime", "daily", "weekly", "off"] = "daily"
    quiet_hours_start: time | None = None
    quiet_hours_end: time | None = None


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    category: Literal["inbox_action", "update"] | None = None,
    unresolved_only: bool = False,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[NotificationOut]:
    stmt = select(Notification).where(Notification.user_id == user.user_id)
    if category is not None:
        stmt = stmt.where(Notification.category == category)
    if unresolved_only:
        stmt = stmt.where(Notification.resolved_at.is_(None))
    rows = db.execute(stmt.order_by(Notification.created_at.desc()).limit(50)).scalars().all()
    return [
        NotificationOut(
            id=n.id,
            project_id=n.project_id,
            category=n.category,
            event_type=n.event_type,
            title=n.title,
            body=n.body,
            target_type=n.target_type,
            target_id=n.target_id,
            read_at=n.read_at,
            resolved_at=n.resolved_at,
            created_at=n.created_at,
        )
        for n in rows
    ]


@router.patch("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> NotificationOut:
    notif = db.get(Notification, notification_id)
    if notif is None or notif.user_id != user.user_id:
        raise ProblemDetailException(404, "Not Found", "Notification not found.")
    if notif.read_at is None:
        notif.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notif)
    return NotificationOut(
        id=notif.id,
        project_id=notif.project_id,
        category=notif.category,
        event_type=notif.event_type,
        title=notif.title,
        body=notif.body,
        target_type=notif.target_type,
        target_id=notif.target_id,
        read_at=notif.read_at,
        resolved_at=notif.resolved_at,
        created_at=notif.created_at,
    )


@router.patch("/notifications/{notification_id}/resolve", response_model=NotificationOut)
def resolve_notification(
    notification_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> NotificationOut:
    notif = db.get(Notification, notification_id)
    if notif is None or notif.user_id != user.user_id:
        raise ProblemDetailException(404, "Not Found", "Notification not found.")
    now = datetime.now(timezone.utc)
    if notif.read_at is None:
        notif.read_at = now
    notif.resolved_at = now
    db.commit()
    db.refresh(notif)
    return NotificationOut(
        id=notif.id,
        project_id=notif.project_id,
        category=notif.category,
        event_type=notif.event_type,
        title=notif.title,
        body=notif.body,
        target_type=notif.target_type,
        target_id=notif.target_id,
        read_at=notif.read_at,
        resolved_at=notif.resolved_at,
        created_at=notif.created_at,
    )


@router.get("/notifications/preferences", response_model=NotificationPrefInOut)
def get_notification_preferences(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> NotificationPrefInOut:
    pref = db.get(NotificationPreference, user.user_id)
    if pref is None:
        return NotificationPrefInOut()
    return NotificationPrefInOut(
        email_enabled=pref.email_enabled,
        push_enabled=pref.push_enabled,
        digest_frequency=pref.digest_frequency,  # type: ignore[arg-type]
        quiet_hours_start=pref.quiet_hours_start,
        quiet_hours_end=pref.quiet_hours_end,
    )


@router.put("/notifications/preferences", response_model=NotificationPrefInOut)
def update_notification_preferences(
    body: NotificationPrefInOut,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> NotificationPrefInOut:
    pref = db.get(NotificationPreference, user.user_id)
    if pref is None:
        pref = NotificationPreference(user_id=user.user_id)
        db.add(pref)
    pref.email_enabled = body.email_enabled
    pref.push_enabled = body.push_enabled
    pref.digest_frequency = body.digest_frequency
    pref.quiet_hours_start = body.quiet_hours_start
    pref.quiet_hours_end = body.quiet_hours_end
    db.commit()
    return body
