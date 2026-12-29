from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from core.security import AuthenticatedUser, get_current_user, get_db_session
from main import app
from modules.m00_core.models import AuditLog, Project, ProjectMember, User, Workspace, WorkspaceMember
from modules.m02_workspace.federated_service import (
    grant_resource_permission,
    resolve_resource_access,
)
from modules.m02_workspace.models import (
    OAuthConnection,
    Resource,
    ResourceFolder,
    ResourceLink,
    ResourcePermission,
    ResourceVersion,
    StorageConfig,
)
from modules.m03_management.models import Task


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
    def __init__(self):
        self.store: dict[type, dict[UUID, object]] = {
            User: {},
            Workspace: {},
            Project: {},
            ResourceFolder: {},
            Resource: {},
            ResourceVersion: {},
            ResourceLink: {},
            ResourcePermission: {},
            StorageConfig: {},
            OAuthConnection: {},
            Task: {},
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
        if cls is Task and getattr(obj, "status", None) is None:
            obj.status = "todo"
        now = datetime.now(timezone.utc)
        if getattr(obj, "created_at", None) is None and hasattr(obj, "created_at"):
            obj.created_at = now
        if getattr(obj, "updated_at", None) is None and hasattr(obj, "updated_at"):
            obj.updated_at = now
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

        if "FROM researchos.project_members" in sql:
            if "SELECT researchos.project_members.role" in sql and len(vals) == 2:
                pid, uid = vals[0], vals[1]
                return _FakeResult([m.role for m in self.proj_members if m.project_id == pid and m.user_id == uid])
            if "SELECT researchos.project_members.user_id" in sql:
                pid = vals[0]
                return _FakeResult([m.user_id for m in self.proj_members if m.project_id == pid and m.role == "lead"])
            return _FakeResult([])

        if "FROM researchos.workspace_members" in sql:
            if len(vals) == 2:
                ws_id, uid = vals[0], vals[1]
                return _FakeResult([m.role for m in self.ws_members if m.workspace_id == ws_id and m.user_id == uid])
            return _FakeResult([])

        if "FROM researchos.workspaces" in sql and "owner_id" in sql:
            uid = vals[0]
            return _FakeResult([w.id for w in self.store[Workspace].values() if w.owner_id == uid])

        if "FROM researchos.resource_permissions" in sql:
            rows = [p for p in self.store[ResourcePermission].values() if p.revoked_at is None]
            if "resource_permissions.resource_id =" in sql and "resource_permissions.user_id =" in sql and "grant_source =" not in sql:
                rid, uid = vals[0], vals[1]
                rows = [p for p in rows if p.resource_id == rid and p.user_id == uid]
            elif "grant_source =" in sql and "source_entity_id =" in sql and "resource_permissions.resource_id =" in sql and "resource_permissions.user_id =" in sql:
                rid, uid, gs, seid = vals[0], vals[1], vals[2], vals[3]
                rows = [p for p in rows if p.resource_id == rid and p.user_id == uid and p.grant_source == gs and p.source_entity_id == seid]
            elif "source_entity_id =" in sql and "grant_source =" in sql:
                seid, gs = vals[0], vals[1]
                rows = [p for p in rows if p.source_entity_id == seid and p.grant_source == gs]
                if "resource_permissions.resource_id =" in sql:
                    rows = [p for p in rows if p.resource_id in vals[2:]]
                if "resource_permissions.user_id =" in sql:
                    rows = [p for p in rows if p.user_id in vals[2:]]
            return _FakeResult(rows)

        if "FROM researchos.resource_links" in sql:
            rows = list(self.store[ResourceLink].values())
            if "target_type =" in sql and "source_id =" in sql:
                sid = vals[1]
                rows = [l for l in rows if l.source_type == "task" and l.source_id == sid and l.target_type == "resource"]
                if "relation =" in sql:
                    rows = [l for l in rows if l.relation == vals[-1]]
            elif "source_type =" in sql and "source_id =" in sql and "relation =" in sql:
                st, sid, tt, tid, rel = vals[0], vals[1], vals[2], vals[3], vals[4]
                rows = [l for l in rows if l.source_type == st and l.source_id == sid and l.target_type == tt and l.target_id == tid and l.relation == rel]
            elif "target_type =" in sql and "target_id =" in sql:
                tid = vals[1]
                rows = [l for l in rows if l.target_type == "resource" and l.target_id == tid]
            return _FakeResult(rows)

        if "FROM researchos.resources" in sql:
            rows = [r for r in self.store[Resource].values() if r.archived_at is None]
            if vals:
                pid = vals[0]
                rows = [r for r in rows if r.project_id == pid]
            return _FakeResult(rows)

        if "FROM researchos.storage_configs" in sql:
            rows = list(self.store[StorageConfig].values())
            if vals:
                rows = [c for c in rows if c.project_id == vals[-1] or c.workspace_id == vals[-1]]
            return _FakeResult(rows)

        return _FakeResult([])


def test_federated_resource_permissions_task_grants_and_central_storage() -> None:
    db = _FakeSession()
    lead_id, member_a, member_b, gvhd_id, outsider_id = uuid4(), uuid4(), uuid4(), uuid4(), uuid4()
    ws = Workspace(id=uuid4(), name="AI Lab", slug="ai-lab", owner_id=lead_id)
    proj = Project(id=uuid4(), workspace_id=ws.id, title="Retail AI", slug="retail-ai", created_by=lead_id)
    db.add(ws)
    db.add(proj)
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=lead_id, role="owner"))
    db.add(ProjectMember(project_id=proj.id, user_id=lead_id, role="lead"))
    db.add(ProjectMember(project_id=proj.id, user_id=member_a, role="member"))
    db.add(ProjectMember(project_id=proj.id, user_id=member_b, role="member"))
    db.add(ProjectMember(project_id=proj.id, user_id=gvhd_id, role="supervisor"))

    # Private resource owned by member_a
    priv_res = Resource(
        id=uuid4(),
        scope_type="project",
        owner_user_id=member_a,
        project_id=proj.id,
        kind="resource",
        resource_type="dataset",
        title="Raw Private Dataset",
        storage_provider="gdrive",
        share_scope="private",
        is_pinned=False,
        availability_status="available",
        created_by=member_a,
    )
    db.add(priv_res)

    # 1. Private resource must NOT be visible to lead, member_b, gvhd, or outsider
    assert resolve_resource_access(db, priv_res, member_a)[0] is True
    assert resolve_resource_access(db, priv_res, lead_id)[0] is False
    assert resolve_resource_access(db, priv_res, member_b)[0] is False
    assert resolve_resource_access(db, priv_res, gvhd_id)[0] is False
    assert resolve_resource_access(db, priv_res, outsider_id)[0] is False

    # Direct grant to member_b must be preserved even after task assignee changes
    grant_resource_permission(
        db,
        resource_id=priv_res.id,
        user_id=member_b,
        permission="view",
        grant_source="direct",
        source_entity_id=None,
        granted_by=member_a,
    )

    active_user = {"uid": member_a}
    app.dependency_overrides[get_db_session] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(user_id=active_user["uid"])
    client = TestClient(app)

    try:
        # 2. member_a creates task assigned to lead_id with priv_res as input -> lead_id gets task_assignee view grant
        t_res = client.post(
            f"/api/v1/projects/{proj.id}/tasks",
            json={"title": "Verify Dataset", "assignee_id": str(lead_id), "input_resource_ids": [str(priv_res.id)]},
        )
        assert t_res.status_code == 201
        task_id = UUID(t_res.json()["id"])
        assert len(t_res.json()["input_resources"]) == 1
        assert resolve_resource_access(db, priv_res, lead_id)[0] is True

        # 3. Reassign task from lead_id to member_b -> lead_id loses task_assignee grant, member_b keeps direct grant + gets task grant
        u_res = client.patch(
            f"/api/v1/projects/{proj.id}/tasks/{task_id}",
            json={"assignee_id": str(member_b)},
        )
        assert u_res.status_code == 200
        assert resolve_resource_access(db, priv_res, lead_id)[0] is False
        assert resolve_resource_access(db, priv_res, member_b)[0] is True

        # 4. Unlinking input resource from task revokes task_assignee grant, keeps direct grant, and NEVER deletes priv_res
        link_id = t_res.json()["input_resources"][0]["link_id"]
        d_res = client.delete(f"/api/v1/projects/{proj.id}/tasks/{task_id}/resources/{link_id}")
        assert d_res.status_code == 200
        assert db.get(Resource, priv_res.id) is not None
        assert resolve_resource_access(db, priv_res, member_b)[0] is True

        # 5. Deliverable submission grants view to lead without auto-completing the task
        active_user["uid"] = member_b
        deliv_create = client.post(
            f"/api/v1/projects/{proj.id}/resources",
            json={
                "kind": "result",
                "resource_type": "notebook",
                "title": "Experiment Result v1",
                "share_scope": "restricted",
                "submission_state": "draft",
            },
        )
        assert deliv_create.status_code == 201
        deliv_id = UUID(deliv_create.json()["id"])
        deliv_obj = db.get(Resource, deliv_id)
        assert deliv_obj is not None
        assert resolve_resource_access(db, deliv_obj, lead_id)[0] is False

        sub_res = client.post(
            f"/api/v1/projects/{proj.id}/tasks/{task_id}/resources",
            json={"resource_id": str(deliv_id), "relation": "deliverable", "submission_state": "submitted"},
        )
        assert sub_res.status_code == 200
        assert sub_res.json()["status"] != "done"
        assert resolve_resource_access(db, deliv_obj, lead_id)[0] is True

        # 6. Promote to shared creates official shared resource without deleting source
        active_user["uid"] = lead_id
        prom_res = client.post(f"/api/v1/resources/{deliv_id}/promote-shared")
        assert prom_res.status_code == 201
        assert prom_res.json()["share_scope"] == "project"
        assert db.get(Resource, deliv_id) is not None

        # 7. Central Storage Config without Google OAuth configured returns honest 501 (no fake success)
        cfg_get = client.get(f"/api/v1/workspaces/{ws.id}/storage-config")
        assert cfg_get.status_code == 200
        assert cfg_get.json()["connection_status"] == "not_configured"
        cfg_put = client.put(
            f"/api/v1/workspaces/{ws.id}/storage-config",
            json={"inherit_workspace": False, "provider": "gdrive", "drive_kind": "shared_drive"},
        )
        assert cfg_put.status_code == 501
    finally:
        app.dependency_overrides.clear()
