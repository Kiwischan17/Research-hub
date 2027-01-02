from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from core.config import get_settings
from core.errors import ProblemDetailException
from core.middleware import rate_limiter
from core.security import AuthenticatedUser, can_view_resource, get_current_user, get_db_session, verify_supabase_jwt
from core.validation import (
    sanitize_csv_cell,
    sanitize_upload_filename,
    validate_doi,
    validate_drive_identifier,
    validate_safe_http_url,
    validate_storage_object_path,
)
from integrations.adapters import create_signed_oauth_state, verify_signed_oauth_state
from main import app, create_app
from test_federated_resources import _FakeSession


def test_oauth_state_signed_single_use_and_rejects_forgery(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OAUTH_TOKEN_ENCRYPTION_KEY", "unit-test-hmac-secret-key-0123456789")
    get_settings.cache_clear()
    try:
        uid = uuid4()
        token = create_signed_oauth_state(uid, "personal", ttl_seconds=120)

        # Valid token succeeds once
        parsed_uid, parsed_purpose = verify_signed_oauth_state(token)
        assert parsed_uid == uid
        assert parsed_purpose == "personal"

        # Replay of same single-use nonce must fail
        with pytest.raises(ProblemDetailException) as replay_err:
            verify_signed_oauth_state(token)
        assert replay_err.value.status == 400

        # Unsigned / forged state like raw "{uuid}:personal" must fail
        with pytest.raises(ProblemDetailException) as forged_err:
            verify_signed_oauth_state(f"{uid}:personal")
        assert forged_err.value.status == 400

        # Tampered signature must fail
        payload_part = token.rsplit(".", 1)[0]
        with pytest.raises(ProblemDetailException) as tamper_err:
            verify_signed_oauth_state(f"{payload_part}.{'0' * 64}")
        assert tamper_err.value.status == 400
    finally:
        get_settings.cache_clear()


def test_url_and_doi_ssrf_xss_validation() -> None:
    assert validate_safe_http_url("https://doi.org/10.1214/12-AOAS545") == "https://doi.org/10.1214/12-AOAS545"
    assert validate_safe_http_url("/avatars/avatar-01.svg", allow_relative_static=True) == "/avatars/avatar-01.svg"

    for bad_url in (
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "file:///etc/passwd",
        "http://127.0.0.1:8000/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://localhost:5432",
        "https://user:pass@example.com",
    ):
        with pytest.raises(ProblemDetailException) as err:
            validate_safe_http_url(bad_url)
        assert err.value.status == 422

    assert validate_doi("https://doi.org/10.1214/12-AOAS545") == "10.1214/12-AOAS545"
    for bad_doi in ("10.1000/../../internal", "http://127.0.0.1/works/1", "10.1000/abc?filter=1"):
        with pytest.raises(ProblemDetailException) as err:
            validate_doi(bad_doi)
        assert err.value.status == 422


def test_upload_filename_and_storage_path_traversal_guards() -> None:
    safe = sanitize_upload_filename("experiment_results.pdf", "application/pdf")
    assert safe.endswith("_experiment_results.pdf")
    assert len(safe) > len("experiment_results.pdf")

    for bad_file in ("../secret.pdf", "xss.html", "vector.svg", "payload.exe", "macro.docm", "script.js"):
        with pytest.raises(ProblemDetailException) as err:
            sanitize_upload_filename(bad_file)
        assert err.value.status == 422

    with pytest.raises(ProblemDetailException):
        sanitize_upload_filename("report.pdf", "text/html")

    assert validate_storage_object_path("projects/p1/u1/file.pdf") == "projects/p1/u1/file.pdf"
    for bad_path in ("../etc/passwd", "projects/../../secret", ".hidden/file.pdf", "projects\\win\\file.pdf"):
        with pytest.raises(ProblemDetailException):
            validate_storage_object_path(bad_path)

    assert validate_drive_identifier("1AbCdEfGhIjKlMnOpQrStUvWxYz") == "1AbCdEfGhIjKlMnOpQrStUvWxYz"
    for bad_id in ("../files", "abc/def", "bad id with spaces"):
        with pytest.raises(ProblemDetailException):
            validate_drive_identifier(bad_id)


def test_csv_formula_injection_neutralized() -> None:
    assert sanitize_csv_cell("=CMD|' /C calc'!A0").startswith("'=")
    assert sanitize_csv_cell("+SUM(1,1)").startswith("'+")
    assert sanitize_csv_cell("-1+1").startswith("'-")
    assert sanitize_csv_cell("@IMPORTXML('http://evil')").startswith("'@")
    assert sanitize_csv_cell("Normal Research Title") == "Normal Research Title"


def test_can_view_resource_never_exposes_private_or_restricted_to_lead() -> None:
    assert can_view_resource("lead", "private") is False
    assert can_view_resource("lead", "restricted") is False
    assert can_view_resource("lead", "project") is True
    assert can_view_resource("lead", "lead_only") is True
    assert can_view_resource("supervisor", "shared_with_supervisor") is True
    assert can_view_resource("supervisor", "project") is False


def test_security_headers_and_production_surface_hardening(monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.headers.get("x-content-type-options") == "nosniff"
    assert resp.headers.get("x-frame-options") == "DENY"
    assert resp.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    # /health/db requires authentication
    db_unauth = client.get("/api/v1/health/db")
    assert db_unauth.status_code == 401

    # Production mode disables /openapi.json and /docs
    monkeypatch.setenv("APP_ENV", "production")
    get_settings.cache_clear()
    try:
        prod_app = create_app()
        prod_client = TestClient(prod_app)
        assert prod_client.get("/api/v1/openapi.json").status_code == 404
        assert prod_client.get("/api/v1/docs").status_code == 404
    finally:
        get_settings.cache_clear()


def test_rate_limiter_enforces_429(monkeypatch: pytest.MonkeyPatch) -> None:
    rate_limiter.reset()
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("RATE_LIMIT_REQUESTS_PER_MINUTE", "3")
    get_settings.cache_clear()
    try:
        rl_app = create_app()
        rl_client = TestClient(rl_app)
        for _ in range(3):
            assert rl_client.get("/api/v1/projects").status_code == 401
        blocked = rl_client.get("/api/v1/projects")
        assert blocked.status_code == 429
        assert "retry-after" in {k.lower(): v for k, v in blocked.headers.items()}
    finally:
        rate_limiter.reset()
        get_settings.cache_clear()


def test_m02_oauth_callback_rejects_unsigned_state() -> None:
    db = _FakeSession()
    app.dependency_overrides[get_db_session] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(user_id=uuid4())
    client = TestClient(app)
    try:
        resp = client.get(f"/api/v1/storage/oauth/google/callback?code=fake&state={uuid4()}:personal")
        assert resp.status_code == 400
    finally:
        app.dependency_overrides.clear()


def test_beta_allowlist_blocks_uninvited_and_revoked_users(monkeypatch: pytest.MonkeyPatch) -> None:
    import core.security as sec_mod

    invited_uid = uuid4()
    outsider_uid = uuid4()
    monkeypatch.setenv("BETA_ALLOWLIST_ENABLED", "true")
    monkeypatch.setenv("BETA_ALLOWED_EMAILS", "Lead@Lab.edu.vn, member1@gmail.com")
    get_settings.cache_clear()

    def _fake_verify(token: str) -> AuthenticatedUser:
        if token == "invited-token":
            return AuthenticatedUser(user_id=invited_uid, email="lead@lab.edu.vn")
        return AuthenticatedUser(user_id=outsider_uid, email="stranger@gmail.com")

    monkeypatch.setattr(sec_mod, "verify_supabase_jwt", _fake_verify)
    try:
        allowed_user = get_current_user("Bearer invited-token")
        assert allowed_user.user_id == invited_uid

        with pytest.raises(ProblemDetailException) as err:
            get_current_user("Bearer outsider-token")
        assert err.value.status == 403

        # Revoking email from allowlist immediately blocks on next request
        monkeypatch.setenv("BETA_ALLOWED_EMAILS", "member1@gmail.com")
        get_settings.cache_clear()
        with pytest.raises(ProblemDetailException) as revoked_err:
            get_current_user("Bearer invited-token")
        assert revoked_err.value.status == 403
    finally:
        get_settings.cache_clear()


def test_unhandled_500_includes_allowed_cors_and_redacts_credentials(monkeypatch, caplog):
    from fastapi.testclient import TestClient
    from core.config import get_settings
    from core.security import AuthenticatedUser, get_current_user, get_db_session
    from main import create_app

    monkeypatch.setenv("CORS_ORIGINS", "https://poel-lab.vercel.app")
    get_settings.cache_clear()
    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(user_id=uuid4(), email="lead@lab.edu.vn")

    def _broken_db():
        raise RuntimeError("connect failed postgresql://researchos_api:supersecretpass@db.example:5432/postgres")

    app.dependency_overrides[get_db_session] = _broken_db
    try:
        client = TestClient(app, raise_server_exceptions=False)
        with caplog.at_level("ERROR", logger="researchos.security"):
            res = client.get("/api/v1/me", headers={"Origin": "https://poel-lab.vercel.app"})
        assert res.status_code == 500
        assert res.headers.get("access-control-allow-origin") == "https://poel-lab.vercel.app"
        assert res.headers.get("access-control-allow-credentials") == "true"
        assert "supersecretpass" not in res.text
        assert "supersecretpass" not in caplog.text

        disallowed = client.get("/api/v1/me", headers={"Origin": "https://evil.example"})
        assert disallowed.status_code == 500
        assert "access-control-allow-origin" not in disallowed.headers
    finally:
        app.dependency_overrides.clear()
        get_settings.cache_clear()


def test_settings_strip_trailing_newlines_from_pasted_env_vars(monkeypatch):
    from core.config import get_settings

    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres\r\n")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co\n ")
    get_settings.cache_clear()
    try:
        settings = get_settings()
        assert settings.database_url == "postgresql://u:p@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres"
        assert settings.supabase_url == "https://example.supabase.co"
    finally:
        get_settings.cache_clear()
