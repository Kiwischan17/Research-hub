from uuid import uuid4

from fastapi.testclient import TestClient

from core.security import can_view_resource
from main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_missing_jwt_returns_401_problem_details() -> None:
    res = client.get("/api/v1/projects")
    assert res.status_code == 401
    assert res.headers["content-type"].startswith("application/problem+json")


def test_invalid_jwt_returns_401() -> None:
    res = client.get("/api/v1/projects", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert res.status_code == 401


def test_supervisor_visibility_isolated_from_pinned_flag() -> None:
    # GVHD (supervisor) must NOT see 'project' or 'lead_only' resources even if pinned
    assert can_view_resource("supervisor", "project") is False
    assert can_view_resource("supervisor", "lead_only") is False
    assert can_view_resource("supervisor", "shared_with_supervisor") is True

    # Member sees project & shared, not lead_only
    assert can_view_resource("member", "project") is True
    assert can_view_resource("member", "lead_only") is False

    # Lead sees all
    assert can_view_resource("lead", "lead_only") is True


def test_unconfigured_integration_returns_501() -> None:
    from integrations.adapters import UnconfiguredIntegrationAdapter
    from core.errors import ProblemDetailException
    import pytest

    adapter = UnconfiguredIntegrationAdapter("Google Drive")
    with pytest.raises(ProblemDetailException) as exc:
        adapter.create_signed_download_url("test.pdf")
    assert exc.value.status == 501
