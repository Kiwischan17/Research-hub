from datetime import datetime, timezone
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from core.security import AuthenticatedUser, get_current_user, get_db_session
from main import app
from modules.m00_core.models import AuditLog, Project, ProjectMember, User, Workspace, WorkspaceMember
from modules.m01_library.models import (
    LibraryEditRequest,
    LibraryEntry,
    LibraryEntryPermission,
    LiteratureMatrixRow,
    Paper,
)
from modules.m01_library.router import _entry_access
from modules.m05_notifications.models import Notification


class _FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def scalars(self):
        return self

    def all(self):
        return list(self._rows)

    def scalar_one_or_none(self):
        return self._rows[0] if self._rows else None


class _FakeSession:
    """Minimal SQLAlchemy-like session for exercising M01 authorization & endpoints."""

    def __init__(self):
        self.store: dict[type, dict[UUID, object]] = {
            User: {},
            Workspace: {},
            WorkspaceMember: {},
            Project: {},
            ProjectMember: {},
            Paper: {},
            LibraryEntry: {},
            LiteratureMatrixRow: {},
            LibraryEntryPermission: {},
            LibraryEditRequest: {},
            Notification: {},
            AuditLog: {},
        }
        self.ws_members: list[WorkspaceMember] = []
        self.proj_members: list[ProjectMember] = []

    def add(self, obj):
        cls = type(obj)
        if cls is WorkspaceMember:
            self.ws_members.append(obj)
            return
        if cls is ProjectMember:
            self.proj_members.append(obj)
            return
        if getattr(obj, "id", None) is None:
            obj.id = uuid4()
        if getattr(obj, "created_at", None) is None and hasattr(obj, "created_at"):
            obj.created_at = datetime.now(timezone.utc)
        if getattr(obj, "updated_at", None) is None and hasattr(obj, "updated_at"):
            obj.updated_at = datetime.now(timezone.utc)
        self.store.setdefault(cls, {})[obj.id] = obj

    def flush(self):
        pass

    def commit(self):
        pass

    def refresh(self, _obj):
        pass

    def delete(self, obj):
        cls = type(obj)
        if cls in self.store and getattr(obj, "id", None) in self.store[cls]:
            del self.store[cls][obj.id]

    def get(self, cls, key):
        return self.store.get(cls, {}).get(key)

    def execute(self, stmt):
        sql = str(stmt)
        params = stmt.compile().params
        vals = list(params.values())

        if "FROM researchos.workspace_members" in sql:
            if len(vals) == 2:
                ws_id, uid = vals[0], vals[1]
                roles = [m.role for m in self.ws_members if m.workspace_id == ws_id and m.user_id == uid]
                return _FakeResult(roles)
            uid = vals[0]
            return _FakeResult([m.workspace_id for m in self.ws_members if m.user_id == uid])

        if "FROM researchos.workspaces" in sql and "owner_id" in sql:
            uid = vals[0]
            ids = [w.id for w in self.store[Workspace].values() if w.owner_id == uid]
            return _FakeResult(ids)

        if "FROM researchos.project_members" in sql:
            if "project_id =" in sql and "user_id =" in sql:
                pid, uid = vals[0], vals[1]
                roles = [m.role for m in self.proj_members if m.project_id == pid and m.user_id == uid]
                return _FakeResult(roles)
            uid = vals[0]
            return _FakeResult([m.project_id for m in self.proj_members if m.user_id == uid])

        if "DELETE FROM researchos.literature_matrix_rows" in sql:
            eid = vals[0]
            self.store[LiteratureMatrixRow] = {
                k: v for k, v in self.store[LiteratureMatrixRow].items() if v.library_entry_id != eid
            }
            return _FakeResult([])

        if "DELETE FROM researchos.library_entry_permissions" in sql:
            eid = vals[0]
            self.store[LibraryEntryPermission] = {
                k: v for k, v in self.store[LibraryEntryPermission].items() if v.library_entry_id != eid
            }
            return _FakeResult([])

        if "DELETE FROM researchos.library_edit_requests" in sql:
            eid = vals[0]
            self.store[LibraryEditRequest] = {
                k: v for k, v in self.store[LibraryEditRequest].items() if v.library_entry_id != eid
            }
            return _FakeResult([])

        if "FROM researchos.library_entry_permissions" in sql and "JOIN researchos.users" in sql:
            eid = vals[0]
            rows = [
                (p, self.store[User][p.user_id])
                for p in self.store[LibraryEntryPermission].values()
                if p.library_entry_id == eid and p.revoked_at is None
            ]
            return _FakeResult(rows)

        if "FROM researchos.library_entry_permissions" in sql:
            eid, uid = vals[0], vals[1]
            rows = [
                p
                for p in self.store[LibraryEntryPermission].values()
                if p.library_entry_id == eid and p.user_id == uid and p.revoked_at is None
            ]
            if "library_entry_permissions.user_id," not in sql:
                return _FakeResult([p.id for p in rows])
            return _FakeResult(rows)

        if "FROM researchos.library_edit_requests" in sql:
            eid, uid = vals[0], vals[1]
            rows = [
                r
                for r in self.store[LibraryEditRequest].values()
                if r.library_entry_id == eid and r.requester_id == uid and ("pending" not in vals or r.status == "pending")
            ]
            rows.sort(key=lambda r: r.created_at, reverse=True)
            return _FakeResult(rows)

        if "FROM researchos.notifications" in sql:
            req_id = vals[1]
            rows = [
                n
                for n in self.store[Notification].values()
                if n.target_type == "library_edit_request" and n.target_id == req_id and n.resolved_at is None
            ]
            return _FakeResult(rows)

        if "FROM researchos.literature_matrix_rows" in sql:
            eid = vals[0]
            rows = [m for m in self.store[LiteratureMatrixRow].values() if m.library_entry_id == eid]
            return _FakeResult(rows)

        if "FROM researchos.library_entries" in sql:
            return _FakeResult(list(self.store[LibraryEntry].values()))

        return _FakeResult([])


def _seed_env():
    db = _FakeSession()
    uploader_id, viewer_id, lead_id, outsider_id = uuid4(), uuid4(), uuid4(), uuid4()
    for uid, name in [
        (uploader_id, "Uploader"),
        (viewer_id, "Viewer"),
        (lead_id, "Project Lead"),
        (outsider_id, "Outsider"),
    ]:
        db.add(User(id=uid, email=f"{uid}@test.local", full_name=name, is_system_admin=False, preferences={}))

    proj = Project(id=uuid4(), title="Retail Research", slug="retail", created_by=lead_id)
    other_proj = Project(id=uuid4(), title="Other Project", slug="other", created_by=uploader_id)
    db.add(proj)
    db.add(other_proj)
    db.add(ProjectMember(project_id=proj.id, user_id=uploader_id, role="member"))
    db.add(ProjectMember(project_id=proj.id, user_id=viewer_id, role="member"))
    db.add(ProjectMember(project_id=proj.id, user_id=lead_id, role="lead"))
    db.add(ProjectMember(project_id=other_proj.id, user_id=uploader_id, role="member"))
    db.add(ProjectMember(project_id=other_proj.id, user_id=viewer_id, role="member"))

    paper = Paper(id=uuid4(), title="Zero-Inflated Demand Paper", authors=["A. Author"], published_year=2026)
    db.add(paper)

    entry = LibraryEntry(
        id=uuid4(),
        scope_type="project",
        project_id=proj.id,
        paper_id=paper.id,
        added_by=uploader_id,
        reading_status="unread",
        is_pinned=False,
        tags=[],
    )
    other_entry = LibraryEntry(
        id=uuid4(),
        scope_type="project",
        project_id=other_proj.id,
        paper_id=paper.id,
        added_by=uploader_id,
        reading_status="unread",
        is_pinned=False,
        tags=[],
    )
    db.add(entry)
    db.add(other_entry)
    return db, proj, other_proj, entry, other_entry, uploader_id, viewer_id, lead_id, outsider_id


def test_contextual_permissions_matrix_and_edit_request_lifecycle() -> None:
    db, proj, other_proj, entry, other_entry, uploader_id, viewer_id, lead_id, outsider_id = _seed_env()
    active_user = {"uid": viewer_id}

    app.dependency_overrides[get_db_session] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(user_id=active_user["uid"])
    client = TestClient(app)

    try:
        # 1. Access matrix check:
        assert _entry_access(db, entry, uploader_id) == (True, True, True, True, False)
        assert _entry_access(db, entry, viewer_id) == (True, False, False, False, True)
        # Project lead can delete within scope, but does NOT implicitly get edit permission:
        assert _entry_access(db, entry, lead_id) == (True, False, True, False, True)
        # Outsider has zero access:
        assert _entry_access(db, entry, outsider_id) == (False, False, False, False, False)

        # 2. Outsider cannot view or request edit:
        active_user["uid"] = outsider_id
        assert client.get(f"/api/v1/library/entries/{entry.id}").status_code == 403
        assert client.post(f"/api/v1/library/entries/{entry.id}/edit-requests", json={"reason": "test"}).status_code == 403

        # 3. Viewer cannot edit or delete before grant:
        active_user["uid"] = viewer_id
        assert client.patch(f"/api/v1/projects/{proj.id}/library/{entry.id}/matrix", json={"research_gap": "x"}).status_code == 403
        assert client.delete(f"/api/v1/library/entries/{entry.id}").status_code == 403

        # 4. Viewer requests edit access; duplicate pending request is blocked:
        req_res = client.post(f"/api/v1/library/entries/{entry.id}/edit-requests", json={"reason": "Cần cập nhật phương pháp"})
        assert req_res.status_code == 201
        req_id = req_res.json()["id"]
        assert req_res.json()["status"] == "pending"
        assert client.post(f"/api/v1/library/entries/{entry.id}/edit-requests", json={"reason": "dup"}).status_code == 409

        # Owner received inbox_action notification:
        owner_notifs = [n for n in db.store[Notification].values() if n.user_id == uploader_id]
        assert len(owner_notifs) == 1
        assert owner_notifs[0].category == "inbox_action"
        assert owner_notifs[0].event_type == "library_edit_requested"

        # 5. Viewer can cancel, then re-request:
        cancel_res = client.post(f"/api/v1/library/edit-requests/{req_id}/cancel")
        assert cancel_res.status_code == 200
        assert cancel_res.json()["status"] == "cancelled"

        req_res2 = client.post(f"/api/v1/library/entries/{entry.id}/edit-requests", json={"reason": "Xin lại"})
        assert req_res2.status_code == 201
        req_id2 = req_res2.json()["id"]

        # Viewer cannot approve their own request:
        assert client.post(f"/api/v1/library/edit-requests/{req_id2}/approve").status_code == 403

        # 6. Uploader approves request -> viewer gains edit & delete ONLY on `entry`, NOT on `other_entry`:
        active_user["uid"] = uploader_id
        app_res = client.post(f"/api/v1/library/edit-requests/{req_id2}/approve")
        assert app_res.status_code == 200
        assert app_res.json()["status"] == "approved"

        active_user["uid"] = viewer_id
        assert _entry_access(db, entry, viewer_id) == (True, True, True, False, False)
        assert _entry_access(db, other_entry, viewer_id) == (True, False, False, False, True)
        edit_res = client.patch(f"/api/v1/projects/{proj.id}/library/{entry.id}/matrix", json={"research_gap": "Updated gap"})
        assert edit_res.status_code == 200
        assert edit_res.json()["research_gap"] == "Updated gap"
        assert client.patch(f"/api/v1/projects/{other_proj.id}/library/{other_entry.id}/matrix", json={"research_gap": "No"}).status_code == 403

        # 7. Uploader revokes edit access -> viewer immediately loses edit & delete:
        active_user["uid"] = uploader_id
        rev_res = client.delete(f"/api/v1/library/entries/{entry.id}/permissions/{viewer_id}")
        assert rev_res.status_code == 204
        assert _entry_access(db, entry, viewer_id) == (True, False, False, False, True)

        # 8. Project lead can delete entry within managed project, even without edit permission:
        active_user["uid"] = lead_id
        assert client.delete(f"/api/v1/library/entries/{entry.id}").status_code == 204
        assert db.get(LibraryEntry, entry.id) is None

        # Audit logs recorded for request, cancel, grant, edit, revoke, delete:
        actions = {a.action for a in db.store[AuditLog].values()}
        assert {"library_edit.requested", "library_edit.cancelled", "library_edit.granted", "library_entry.edited", "library_edit.revoked", "library_entry.deleted"} <= actions
    finally:
        app.dependency_overrides.clear()
