from functools import lru_cache
import re
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "ResearchOS API"
    app_env: str = "development"
    api_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:5173"

    # Runtime DB URL (least-privilege role: researchos_api, Direct/Session pooler)
    database_url: str = ""
    # Migration DB URL (owner role, used ONLY by Alembic)
    database_migration_url: str = ""

    # Supabase Auth (JWKS verification)
    supabase_url: str = ""
    supabase_jwks_url: str = ""
    supabase_jwt_audience: str = "authenticated"
    supabase_jwt_issuer: str = ""

    # Supabase Storage (backend-only private bucket signed URLs; never expose to frontend)
    supabase_service_role_key: str = ""
    supabase_storage_bucket: str = "researchos-private"

    # Google Drive OAuth (minimal drive.file scope; backend-only secrets)
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/v1/storage/oauth/google/callback"
    oauth_token_encryption_key: str = ""

    # Abuse / Cost Protection Limits
    rate_limit_enabled: bool = True
    rate_limit_requests_per_minute: int = 120
    rate_limit_sensitive_per_minute: int = 20
    max_request_body_bytes: int = 2 * 1024 * 1024  # 2 MiB JSON API payload cap
    max_upload_file_bytes: int = 25 * 1024 * 1024  # 25 MiB research file upload cap

    # Internal Beta Allowlist (backend-enforced access control)
    beta_allowlist_enabled: bool = False
    beta_allowed_emails: str = ""

    @field_validator(
        "database_url",
        "database_migration_url",
        "supabase_url",
        "supabase_jwks_url",
        "supabase_jwt_audience",
        "supabase_jwt_issuer",
        "supabase_service_role_key",
        "google_client_id",
        "google_client_secret",
        "google_redirect_uri",
        "oauth_token_encryption_key",
        mode="before",
    )
    @classmethod
    def _strip_env_whitespace(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @property
    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"

    @property
    def beta_allowed_email_set(self) -> frozenset[str]:
        return frozenset(
            e.strip().lower()
            for e in re.split(r"[,;\s]+", self.beta_allowed_emails)
            if e.strip()
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_jwt_issuer(self) -> str | None:
        if self.supabase_jwt_issuer:
            return self.supabase_jwt_issuer.rstrip("/")
        if self.supabase_url:
            return f"{self.supabase_url.rstrip('/')}/auth/v1"
        return None


@lru_cache
def get_settings() -> Settings:
    return Settings()
