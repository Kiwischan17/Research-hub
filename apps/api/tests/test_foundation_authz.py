from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from core.errors import ProblemDetailException
from core.security import can_view_resource, decode_and_validate_jwt
from integrations.adapters import UnconfiguredIntegrationAdapter
from main import app

client = TestClient(app)


def _generate_rsa_pair():
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return priv, priv.public_key()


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


def test_jwt_enforces_issuer_audience_and_expiration() -> None:
    priv, pub = _generate_rsa_pair()
    uid = str(uuid4())
    now = datetime.now(timezone.utc)

    valid_token = jwt.encode(
        {
            "sub": uid,
            "aud": "authenticated",
            "iss": "https://demo.supabase.co/auth/v1",
            "exp": int((now + timedelta(minutes=10)).timestamp()),
        },
        priv,
        algorithm="RS256",
    )
    user = decode_and_validate_jwt(
        valid_token, pub, ["RS256"], audience="authenticated", issuer="https://demo.supabase.co/auth/v1"
    )
    assert str(user.user_id) == uid

    # Wrong issuer must fail
    with pytest.raises(jwt.InvalidIssuerError):
        decode_and_validate_jwt(
            valid_token, pub, ["RS256"], audience="authenticated", issuer="https://evil.supabase.co/auth/v1"
        )

    # Expired token must fail
    expired_token = jwt.encode(
        {
            "sub": uid,
            "aud": "authenticated",
            "iss": "https://demo.supabase.co/auth/v1",
            "exp": int((now - timedelta(minutes=5)).timestamp()),
        },
        priv,
        algorithm="RS256",
    )
    with pytest.raises(jwt.ExpiredSignatureError):
        decode_and_validate_jwt(
            expired_token, pub, ["RS256"], audience="authenticated", issuer="https://demo.supabase.co/auth/v1"
        )


def test_supervisor_visibility_isolated_from_pinned_flag_and_supports_grant_revoke() -> None:
    assert can_view_resource("supervisor", "project", has_explicit_supervisor_grant=False) is False
    assert can_view_resource("supervisor", "lead_only", has_explicit_supervisor_grant=False) is False
    assert can_view_resource("supervisor", "shared_with_supervisor", has_explicit_supervisor_grant=False) is True
    # Explicit per-GVHD grant allows access; revoking (False) immediately blocks
    assert can_view_resource("supervisor", "project", has_explicit_supervisor_grant=True) is True

    assert can_view_resource("member", "project") is True
    assert can_view_resource("member", "lead_only") is False
    assert can_view_resource("lead", "lead_only") is True


def test_unconfigured_integration_returns_501() -> None:
    adapter = UnconfiguredIntegrationAdapter("Google Drive")
    with pytest.raises(ProblemDetailException) as exc:
        adapter.create_signed_download_url("test.pdf")
    assert exc.value.status == 501
