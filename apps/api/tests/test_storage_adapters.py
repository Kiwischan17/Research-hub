from cryptography.fernet import Fernet
import pytest

from core.config import get_settings
from core.errors import ProblemDetailException
from integrations.adapters import (
    DRIVE_FILE_SCOPE,
    GoogleDriveAdapter,
    SupabaseStorageAdapter,
    decrypt_secret,
    encrypt_secret,
)


def test_unconfigured_adapters_fail_with_501(monkeypatch) -> None:
    monkeypatch.setenv("SUPABASE_URL", "")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "")
    get_settings.cache_clear()

    try:
        supa = SupabaseStorageAdapter()
        assert supa.is_configured is False
        with pytest.raises(ProblemDetailException) as exc1:
            supa.create_signed_upload_url("projects/p1/test.pdf")
        assert exc1.value.status == 501

        drive = GoogleDriveAdapter()
        assert drive.is_configured is False
        with pytest.raises(ProblemDetailException) as exc2:
            drive.build_auth_url("state-1")
        assert exc2.value.status == 501
    finally:
        get_settings.cache_clear()


def test_google_oauth_url_uses_minimal_drive_file_scope_and_fernet_encryption(monkeypatch) -> None:
    fernet_key = Fernet.generate_key().decode("utf-8")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "demo-client-id")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "demo-client-secret")
    monkeypatch.setenv("GOOGLE_REDIRECT_URI", "http://localhost:8000/api/v1/storage/oauth/google/callback")
    monkeypatch.setenv("OAUTH_TOKEN_ENCRYPTION_KEY", fernet_key)
    get_settings.cache_clear()

    try:
        drive = GoogleDriveAdapter()
        assert drive.is_configured is True
        url = drive.build_auth_url("user-1:personal")
        assert "scope=" in url
        assert "drive.file" in url
        assert "https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive%20" not in url  # never full drive scope
        assert DRIVE_FILE_SCOPE == "https://www.googleapis.com/auth/drive.file"

        token_cipher = encrypt_secret("refresh-token-xyz")
        assert token_cipher != "refresh-token-xyz"
        assert decrypt_secret(token_cipher) == "refresh-token-xyz"
    finally:
        get_settings.cache_clear()
