import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any
from urllib.parse import urlencode
from uuid import UUID

import httpx
from cryptography.fernet import Fernet

from core.config import get_settings
from core.errors import ProblemDetailException
from core.validation import validate_drive_identifier, validate_storage_object_path

DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file"

# Bounded single-use nonce registry for OAuth CSRF/replay protection
_CONSUMED_OAUTH_NONCES: dict[str, float] = {}


def _oauth_signing_secret() -> bytes:
    settings = get_settings()
    secret = settings.oauth_token_encryption_key.strip() or settings.google_client_secret.strip()
    if not secret:
        raise ProblemDetailException(
            500,
            "OAuth State Key Missing",
            "OAUTH_TOKEN_ENCRYPTION_KEY or GOOGLE_CLIENT_SECRET must be configured on the backend.",
        )
    return secret.encode("utf-8")


def _prune_expired_nonces(now: float) -> None:
    expired = [nonce for nonce, exp in _CONSUMED_OAUTH_NONCES.items() if exp <= now]
    for nonce in expired:
        _CONSUMED_OAUTH_NONCES.pop(nonce, None)


def create_signed_oauth_state(user_id: UUID, purpose: str, ttl_seconds: int = 600) -> str:
    """Create an HMAC-SHA256 signed, expiring, single-use OAuth state token (RFC 6749 §10.12)."""
    if purpose not in ("personal", "central"):
        raise ProblemDetailException(400, "Invalid OAuth Purpose", "Unsupported OAuth purpose.")
    now = time.time()
    payload = {
        "uid": str(user_id),
        "purpose": purpose,
        "nonce": secrets.token_urlsafe(16),
        "exp": int(now + ttl_seconds),
    }
    payload_b64 = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii").rstrip("=")
    sig = hmac.new(_oauth_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{payload_b64}.{sig}"


def verify_signed_oauth_state(token: str) -> tuple[UUID, str]:
    """Verify HMAC signature, expiration, and single-use nonce on an OAuth callback state parameter."""
    if not token or "." not in token or len(token) > 1024:
        raise ProblemDetailException(400, "Invalid OAuth State", "Malformed or unsigned state parameter.")
    payload_b64, provided_sig = token.rsplit(".", 1)
    expected_sig = hmac.new(_oauth_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(provided_sig, expected_sig):
        raise ProblemDetailException(400, "Invalid OAuth State", "OAuth state signature verification failed.")

    padding = "=" * (-len(payload_b64) % 4)
    try:
        raw = base64.urlsafe_b64decode((payload_b64 + padding).encode("ascii"))
        data = json.loads(raw.decode("utf-8"))
        user_id = UUID(str(data["uid"]))
        purpose = str(data["purpose"])
        nonce = str(data["nonce"])
        exp = float(data["exp"])
    except Exception as exc:
        raise ProblemDetailException(400, "Invalid OAuth State", "Invalid OAuth state payload.") from exc

    if purpose not in ("personal", "central") or len(nonce) < 8:
        raise ProblemDetailException(400, "Invalid OAuth State", "Invalid OAuth state claims.")

    now = time.time()
    _prune_expired_nonces(now)
    if exp <= now:
        raise ProblemDetailException(400, "Expired OAuth State", "OAuth authorization state has expired.")
    if nonce in _CONSUMED_OAUTH_NONCES:
        raise ProblemDetailException(400, "Replayed OAuth State", "OAuth state token has already been used.")
    _CONSUMED_OAUTH_NONCES[nonce] = exp
    return user_id, purpose


def encrypt_secret(plaintext: str) -> str:
    key = get_settings().oauth_token_encryption_key.strip()
    if not key:
        raise ProblemDetailException(
            500,
            "Encryption Key Missing",
            "OAUTH_TOKEN_ENCRYPTION_KEY must be configured on the backend before storing OAuth tokens.",
        )
    return Fernet(key.encode("utf-8")).encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    key = get_settings().oauth_token_encryption_key.strip()
    if not key:
        raise ProblemDetailException(
            500,
            "Encryption Key Missing",
            "OAUTH_TOKEN_ENCRYPTION_KEY is required to decrypt OAuth tokens.",
        )
    return Fernet(key.encode("utf-8")).decrypt(ciphertext.encode("utf-8")).decode("utf-8")


class SupabaseStorageAdapter:
    """Private bucket signed-URL adapter for Supabase Storage (Free Tier)."""

    def __init__(self) -> None:
        settings = get_settings()
        self.base_url = settings.supabase_url.rstrip("/")
        self.service_key = settings.supabase_service_role_key.strip()
        self.bucket = settings.supabase_storage_bucket.strip() or "researchos-private"

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url and self.service_key)

    def _require_configured(self) -> None:
        if not self.is_configured:
            raise ProblemDetailException(
                501,
                "Supabase Storage Not Configured",
                "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for Supabase Storage signed URLs.",
            )

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.service_key}",
            "apikey": self.service_key,
            "Content-Type": "application/json",
        }

    def create_signed_upload_url(self, path: str, expires_in_seconds: int = 300) -> str:
        self._require_configured()
        clean_path = validate_storage_object_path(path)
        url = f"{self.base_url}/storage/v1/object/upload/sign/{self.bucket}/{clean_path}"
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(url, headers=self._headers(), json={"expiresIn": expires_in_seconds})
        if resp.status_code not in (200, 201):
            raise ProblemDetailException(502, "Storage Error", f"Failed to create signed upload URL ({resp.status_code}).")
        data = resp.json()
        signed = data.get("url") or data.get("signedURL") or ""
        return f"{self.base_url}/storage/v1{signed}" if signed.startswith("/") else signed

    def create_signed_download_url(self, path: str, expires_in_seconds: int = 300) -> str:
        self._require_configured()
        clean_path = validate_storage_object_path(path)
        url = f"{self.base_url}/storage/v1/object/sign/{self.bucket}/{clean_path}"
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(url, headers=self._headers(), json={"expiresIn": expires_in_seconds})
        if resp.status_code not in (200, 201):
            raise ProblemDetailException(502, "Storage Error", f"Failed to create signed download URL ({resp.status_code}).")
        data = resp.json()
        signed = data.get("signedURL") or data.get("url") or ""
        return f"{self.base_url}/storage/v1{signed}" if signed.startswith("/") else signed


class GoogleDriveAdapter:
    """Google Drive API v3 adapter strictly scoped to https://www.googleapis.com/auth/drive.file."""

    AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
    TOKEN_URL = "https://oauth2.googleapis.com/token"
    DRIVE_API = "https://www.googleapis.com/drive/v3"
    UPLOAD_API = "https://www.googleapis.com/upload/drive/v3"

    def __init__(self) -> None:
        settings = get_settings()
        self.client_id = settings.google_client_id.strip()
        self.client_secret = settings.google_client_secret.strip()
        self.redirect_uri = settings.google_redirect_uri.strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def _require_configured(self) -> None:
        if not self.is_configured:
            raise ProblemDetailException(
                501,
                "Google Drive OAuth Not Configured",
                "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured on the backend.",
            )

    def build_auth_url(self, state: str) -> str:
        self._require_configured()
        params = {
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "response_type": "code",
            "scope": f"{DRIVE_FILE_SCOPE} https://www.googleapis.com/auth/userinfo.email",
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
        return f"{self.AUTH_URL}?{urlencode(params)}"

    async def exchange_code(self, code: str) -> dict[str, Any]:
        self._require_configured()
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                self.TOKEN_URL,
                data={
                    "code": code,
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "redirect_uri": self.redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            if resp.status_code != 200:
                raise ProblemDetailException(502, "OAuth Exchange Failed", f"Google token exchange returned {resp.status_code}.")
            return resp.json()

    async def refresh_access_token(self, refresh_token: str) -> dict[str, Any]:
        self._require_configured()
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                self.TOKEN_URL,
                data={
                    "refresh_token": refresh_token,
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "grant_type": "refresh_token",
                },
            )
            if resp.status_code != 200:
                raise ProblemDetailException(401, "OAuth Refresh Failed", "Google Drive OAuth connection expired or revoked.")
            return resp.json()

    async def get_about_quota(self, access_token: str) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.DRIVE_API}/about",
                params={"fields": "user(emailAddress,displayName),storageQuota(limit,usage,usageInDrive)"},
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if resp.status_code != 200:
                raise ProblemDetailException(502, "Drive API Error", f"Failed to read Drive quota ({resp.status_code}).")
            return resp.json()

    async def get_file_metadata(self, file_id: str, access_token: str) -> dict[str, Any]:
        safe_file_id = validate_drive_identifier(file_id, "file_id")
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.DRIVE_API}/files/{safe_file_id}",
                params={"fields": "id,name,mimeType,size,webViewLink,trashed", "supportsAllDrives": "true"},
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if resp.status_code == 404:
                raise ProblemDetailException(404, "Drive File Unavailable", "File not found or inaccessible under drive.file scope.")
            if resp.status_code != 200:
                raise ProblemDetailException(502, "Drive API Error", f"Failed to fetch Drive metadata ({resp.status_code}).")
            return resp.json()

    async def create_folder(self, name: str, parent_id: str | None, access_token: str) -> dict[str, Any]:
        body: dict[str, Any] = {"name": name, "mimeType": "application/vnd.google-apps.folder"}
        if parent_id:
            body["parents"] = [validate_drive_identifier(parent_id, "parent_id")]
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{self.DRIVE_API}/files",
                params={"supportsAllDrives": "true", "fields": "id,name,webViewLink"},
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
                json=body,
            )
            if resp.status_code not in (200, 201):
                raise ProblemDetailException(502, "Drive API Error", f"Failed to create Drive folder ({resp.status_code}).")
            return resp.json()

    async def share_file_with_user(self, file_id: str, email: str, role: str, access_token: str) -> dict[str, Any]:
        """Grant Drive permission ('reader' or 'writer') to a specific user email (never anyoneWithLink)."""
        safe_file_id = validate_drive_identifier(file_id, "file_id")
        drive_role = "writer" if role == "edit" else "reader"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{self.DRIVE_API}/files/{safe_file_id}/permissions",
                params={"supportsAllDrives": "true", "sendNotificationEmail": "false"},
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
                json={"type": "user", "role": drive_role, "emailAddress": email},
            )
            if resp.status_code not in (200, 201):
                raise ProblemDetailException(502, "Drive Share Failed", f"Google Drive refused permission grant ({resp.status_code}).")
            return resp.json()

    async def revoke_file_permission(self, file_id: str, permission_id: str, access_token: str) -> None:
        safe_file_id = validate_drive_identifier(file_id, "file_id")
        safe_perm_id = validate_drive_identifier(permission_id, "permission_id")
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.delete(
                f"{self.DRIVE_API}/files/{safe_file_id}/permissions/{safe_perm_id}",
                params={"supportsAllDrives": "true"},
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if resp.status_code not in (200, 204, 404):
                raise ProblemDetailException(502, "Drive Revoke Failed", f"Failed to revoke Drive permission ({resp.status_code}).")


class UnconfiguredIntegrationAdapter:
    """Safe placeholder adapter for remaining Phase 08 providers (Crossref/GitHub/Email)."""

    def __init__(self, provider_name: str):
        self.provider_name = provider_name

    def _not_enabled(self) -> None:
        raise ProblemDetailException(
            501,
            "Integration Not Configured",
            f"{self.provider_name} integration is scheduled for Phase 08 activation.",
        )

    def create_signed_upload_url(self, path: str, expires_in_seconds: int = 300) -> str:
        self._not_enabled()
        return ""

    def create_signed_download_url(self, path: str, expires_in_seconds: int = 300) -> str:
        self._not_enabled()
        return ""

    async def fetch_by_doi(self, doi: str) -> dict[str, Any]:
        self._not_enabled()
        return {}

    async def get_file_metadata(self, file_id: str, access_token: str) -> dict[str, Any]:
        self._not_enabled()
        return {}

    async def get_file_content(self, owner: str, repo: str, path: str, ref: str | None = None) -> dict[str, Any]:
        self._not_enabled()
        return {}

    async def send_email(self, to: str, subject: str, html_body: str) -> None:
        self._not_enabled()
