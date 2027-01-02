from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session, require_project_role
from core.validation import validate_safe_http_url
from modules.m04_calendar.models import AvailabilityPoll, CalendarEvent, MeetingMinute, PollResponse

router = APIRouter(tags=["M04 Calendar & Scheduling"])


class EventCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    event_type: Literal["meeting", "milestone", "personal"] = "meeting"
    start_at: datetime
    end_at: datetime
    location: str | None = None
    meeting_url: str | None = None


class EventOut(BaseModel):
    id: UUID
    project_id: UUID | None = None
    title: str
    event_type: str
    start_at: datetime
    end_at: datetime
    location: str | None = None
    meeting_url: str | None = None


class PollCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    candidate_slots: list[str] = Field(min_length=1, max_length=50)


class PollOut(BaseModel):
    id: UUID
    project_id: UUID
    title: str
    candidate_slots: list
    status: str
    response_count: int


class PollRespondIn(BaseModel):
    available_slots: list[str] = Field(max_length=50)


class PollStatusUpdate(BaseModel):
    status: Literal["open", "closed", "confirmed"]


class MeetingMinuteIn(BaseModel):
    agenda: str | None = None
    notes: str | None = None
    supervisor_feedback: str | None = None
    decisions: list[str] = Field(default_factory=list)


class MeetingMinuteOut(BaseModel):
    id: UUID
    event_id: UUID
    agenda: str | None = None
    notes: str | None = None
    supervisor_feedback: str | None = None
    decisions: list


@router.get("/projects/{project_id}/events", response_model=list[EventOut])
def list_project_events(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[EventOut]:
    require_project_role(db, project_id, user.user_id)
    rows = db.execute(select(CalendarEvent).where(CalendarEvent.project_id == project_id).order_by(CalendarEvent.start_at.asc())).scalars().all()
    return [
        EventOut(
            id=e.id,
            project_id=e.project_id,
            title=e.title,
            event_type=e.event_type,
            start_at=e.start_at,
            end_at=e.end_at,
            location=e.location,
            meeting_url=e.meeting_url,
        )
        for e in rows
    ]


@router.post("/projects/{project_id}/events", response_model=EventOut, status_code=201)
def create_project_event(
    project_id: UUID,
    body: EventCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> EventOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    if body.end_at <= body.start_at:
        raise ProblemDetailException(422, "Invalid Time Range", "end_at must be after start_at.")
    safe_meeting_url = validate_safe_http_url(body.meeting_url, field_name="meeting_url")
    ev = CalendarEvent(
        project_id=project_id,
        organizer_id=user.user_id,
        title=body.title,
        event_type=body.event_type,
        start_at=body.start_at,
        end_at=body.end_at,
        location=body.location,
        meeting_url=safe_meeting_url,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return EventOut(
        id=ev.id,
        project_id=ev.project_id,
        title=ev.title,
        event_type=ev.event_type,
        start_at=ev.start_at,
        end_at=ev.end_at,
        location=ev.location,
        meeting_url=ev.meeting_url,
    )


class EventUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    event_type: Literal["meeting", "milestone", "deadline", "review_due", "defense"] | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    location: str | None = None
    meeting_url: str | None = None


@router.patch("/projects/{project_id}/events/{event_id}", response_model=EventOut)
def update_project_event(
    project_id: UUID,
    event_id: UUID,
    body: EventUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> EventOut:
    role = require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    ev = db.get(CalendarEvent, event_id)
    if ev is None or ev.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Event not found.")
    if role != "lead" and ev.organizer_id != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the organizer or project lead can edit this event.")
    if body.title is not None:
        ev.title = body.title.strip()
    if body.event_type is not None:
        ev.event_type = body.event_type
    if body.start_at is not None:
        ev.start_at = body.start_at
    if body.end_at is not None:
        ev.end_at = body.end_at
    if ev.end_at <= ev.start_at:
        raise ProblemDetailException(422, "Invalid Time Range", "end_at must be after start_at.")
    if "location" in body.model_fields_set:
        ev.location = body.location
    if "meeting_url" in body.model_fields_set:
        ev.meeting_url = validate_safe_http_url(body.meeting_url, field_name="meeting_url") if body.meeting_url else None
    db.commit()
    db.refresh(ev)
    return EventOut(
        id=ev.id,
        project_id=ev.project_id,
        title=ev.title,
        event_type=ev.event_type,
        start_at=ev.start_at,
        end_at=ev.end_at,
        location=ev.location,
        meeting_url=ev.meeting_url,
    )


@router.delete("/projects/{project_id}/events/{event_id}", status_code=204)
def delete_project_event(
    project_id: UUID,
    event_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> None:
    role = require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    ev = db.get(CalendarEvent, event_id)
    if ev is None or ev.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Event not found.")
    if role != "lead" and ev.organizer_id != user.user_id:
        raise ProblemDetailException(403, "Forbidden", "Only the organizer or project lead can delete this event.")
    db.delete(ev)
    db.commit()


@router.get("/projects/{project_id}/polls", response_model=list[PollOut])
def list_project_polls(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[PollOut]:
    require_project_role(db, project_id, user.user_id)
    polls = db.execute(select(AvailabilityPoll).where(AvailabilityPoll.project_id == project_id).order_by(AvailabilityPoll.created_at.desc())).scalars().all()
    out: list[PollOut] = []
    for p in polls:
        cnt = len(db.execute(select(PollResponse.user_id).where(PollResponse.poll_id == p.id)).all())
        out.append(PollOut(id=p.id, project_id=p.project_id, title=p.title, candidate_slots=p.candidate_slots, status=p.status, response_count=cnt))
    return out


@router.post("/projects/{project_id}/polls", response_model=PollOut, status_code=201)
def create_project_poll(
    project_id: UUID,
    body: PollCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> PollOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    poll = AvailabilityPoll(
        project_id=project_id,
        organizer_id=user.user_id,
        title=body.title,
        candidate_slots=body.candidate_slots,
    )
    db.add(poll)
    db.commit()
    db.refresh(poll)
    return PollOut(id=poll.id, project_id=poll.project_id, title=poll.title, candidate_slots=poll.candidate_slots, status=poll.status, response_count=0)


@router.post("/projects/{project_id}/polls/{poll_id}/respond")
def respond_to_poll(
    project_id: UUID,
    poll_id: UUID,
    body: PollRespondIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    poll = db.get(AvailabilityPoll, poll_id)
    if poll is None or poll.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Poll not found.")
    if poll.status != "open":
        raise ProblemDetailException(409, "Poll Closed", "Cannot submit responses to a closed or confirmed poll.")

    resp = db.execute(select(PollResponse).where(PollResponse.poll_id == poll_id, PollResponse.user_id == user.user_id)).scalar_one_or_none()
    if resp is None:
        db.add(PollResponse(poll_id=poll_id, user_id=user.user_id, available_slots=body.available_slots))
    else:
        resp.available_slots = body.available_slots
    db.commit()
    return {"poll_id": str(poll_id), "status": "recorded"}


@router.patch("/projects/{project_id}/polls/{poll_id}", response_model=PollOut)
def update_poll_status(
    project_id: UUID,
    poll_id: UUID,
    body: PollStatusUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> PollOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    poll = db.get(AvailabilityPoll, poll_id)
    if poll is None or poll.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Poll not found.")
    poll.status = body.status
    db.commit()
    db.refresh(poll)
    cnt = len(db.execute(select(PollResponse.user_id).where(PollResponse.poll_id == poll.id)).all())
    return PollOut(id=poll.id, project_id=poll.project_id, title=poll.title, candidate_slots=poll.candidate_slots, status=poll.status, response_count=cnt)


@router.get("/projects/{project_id}/events/{event_id}/minutes", response_model=MeetingMinuteOut | None)
def get_meeting_minutes(
    project_id: UUID,
    event_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> MeetingMinuteOut | None:
    require_project_role(db, project_id, user.user_id)
    ev = db.get(CalendarEvent, event_id)
    if ev is None or ev.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Calendar event not found in this project.")
    m = db.execute(select(MeetingMinute).where(MeetingMinute.project_id == project_id, MeetingMinute.event_id == event_id)).scalar_one_or_none()
    if m is None:
        return None
    return MeetingMinuteOut(id=m.id, event_id=m.event_id, agenda=m.agenda, notes=m.notes, supervisor_feedback=m.supervisor_feedback, decisions=m.decisions)


@router.put("/projects/{project_id}/events/{event_id}/minutes", response_model=MeetingMinuteOut)
def upsert_meeting_minutes(
    project_id: UUID,
    event_id: UUID,
    body: MeetingMinuteIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> MeetingMinuteOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member", "supervisor"))
    ev = db.get(CalendarEvent, event_id)
    if ev is None or ev.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Calendar event not found in this project.")
    m = db.execute(select(MeetingMinute).where(MeetingMinute.project_id == project_id, MeetingMinute.event_id == event_id)).scalar_one_or_none()
    if m is None:
        m = MeetingMinute(event_id=event_id, project_id=project_id, created_by=user.user_id)
        db.add(m)
    m.agenda = body.agenda
    m.notes = body.notes
    m.supervisor_feedback = body.supervisor_feedback
    m.decisions = body.decisions
    db.commit()
    db.refresh(m)
    return MeetingMinuteOut(id=m.id, event_id=m.event_id, agenda=m.agenda, notes=m.notes, supervisor_feedback=m.supervisor_feedback, decisions=m.decisions)
