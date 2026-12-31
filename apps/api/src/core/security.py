from dataclasses import dataclass
from typing import Iterable
from uuid import UUID

import jwt
from fastapi import Depends, Header
from jwt import PyJWKClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.config import get_settings
from core.db import get_db
from core.errors import ProblemDetailException


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: UUID
    email: str | None = None


_jwk_client: PyJWKClient | None = None


def _get_jwk_client() -> PyJWKClient:
    global _jwk_client
    settings = get_settings()
    jwks_url = settings.supabase_jwks_url or (
        f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        if settings.supabase_url
        else ""
    )
    if not jwks_url:
        raise ProblemDetailException(500, "Auth Misconfigured", "SUPABASE_JWKS_URL is not configured.")
    if _jwk_client is None:
        _jwk_client = PyJWKClient(jwks_url, cache_keys=True)
    return _jwk_client


def decode_and_validate_jwt(token: str, key: object, algorithms: list[str], audience: str, issuer: str | None) -> AuthenticatedUser:
    """Decode JWT enforcing signature, expiration, audience, subject, and issuer."""
    decode_kwargs: dict = {
        "algorithms": algorithms,
        "audience": audience,
        "options": {"require": ["exp", "sub", "aud"]},
    }
    if issuer:
        decode_kwargs["issuer"] = issuer
        decode_kwargs["options"]["require"].append("iss")

    payload = jwt.decode(token, key, **decode_kwargs)
    return AuthenticatedUser(user_id=UUID(payload["sub"]), email=payload.get("email"))


def verify_supabase_jwt(token: str) -> AuthenticatedUser:
    """Verify Supabase access token using JWKS (ES256/RS256)."""
    settings = get_settings()
    try:
        jwt.get_unverified_header(token)
    except Exception as exc:
        raise ProblemDetailException(401, "Unauthorized", "Malformed authentication token.") from exc

    try:
        jwk_client = _get_jwk_client()
        signing_key = jwk_client.get_signing_key_from_jwt(token)
        return decode_and_validate_jwt(
            token=token,
            key=signing_key.key,
            algorithms=["ES256", "RS256"],
            audience=settings.supabase_jwt_audience,
            issuer=settings.resolved_jwt_issuer,
        )
    except ProblemDetailException:
        raise
    except Exception as exc:
        raise ProblemDetailException(401, "Unauthorized", "Invalid or expired authentication token.") from exc


def get_current_user(authorization: str | None = Header(default=None)) -> AuthenticatedUser:
    if not authorization or not authorization.startswith("Bearer "):
        raise ProblemDetailException(401, "Unauthorized", "Missing Bearer token.")
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise ProblemDetailException(401, "Unauthorized", "Empty Bearer token.")
    user = verify_supabase_jwt(token)
    settings = get_settings()
    if settings.beta_allowlist_enabled:
        email_norm = (user.email or "").strip().lower()
        if not email_norm or email_norm not in settings.beta_allowed_email_set:
            raise ProblemDetailException(
                403,
                "Beta Access Restricted",
                "Tài khoản của bạn chưa nằm trong danh sách mời Beta nội bộ POEL.",
            )
    return user


def get_project_role(db: Session, project_id: UUID, user_id: UUID) -> str | None:
    """Check explicit project membership. Workspace owners & system admins do NOT implicitly inherit project access."""
    from modules.m00_core.models import ProjectMember

    stmt = select(ProjectMember.role).where(
        ProjectMember.project_id == project_id,
        ProjectMember.user_id == user_id,
    )
    return db.execute(stmt).scalar_one_or_none()


def require_project_role(
    db: Session,
    project_id: UUID,
    user_id: UUID,
    allowed_roles: Iterable[str] = ("lead", "member", "supervisor", "viewer"),
) -> str:
    role = get_project_role(db, project_id, user_id)
    if role is None or role not in set(allowed_roles):
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this project.")
    return role


def get_workspace_role(db: Session, workspace_id: UUID, user_id: UUID) -> str | None:
    """Check explicit workspace membership or ownership."""
    from modules.m00_core.models import Workspace, WorkspaceMember

    stmt = select(WorkspaceMember.role).where(
        WorkspaceMember.workspace_id == workspace_id,
        WorkspaceMember.user_id == user_id,
    )
    role = db.execute(stmt).scalar_one_or_none()
    if role is not None:
        return role
    owner_id = db.execute(select(Workspace.owner_id).where(Workspace.id == workspace_id)).scalar_one_or_none()
    if owner_id == user_id:
        return "owner"
    return None


def require_workspace_role(
    db: Session,
    workspace_id: UUID,
    user_id: UUID,
    allowed_roles: Iterable[str] = ("owner", "admin", "lead", "member", "viewer"),
) -> str:
    role = get_workspace_role(db, workspace_id, user_id)
    if role is None or role not in set(allowed_roles):
        raise ProblemDetailException(403, "Forbidden", "You do not have access to this workspace.")
    return role


def can_view_resource(
    project_role: str,
    share_scope: str,
    has_explicit_supervisor_grant: bool = False,
) -> bool:
    """Enforce object-level visibility.

    - 'private' and 'restricted' NEVER implicitly grant access to leads, members, viewers, or supervisors.
    - 'supervisor' (GVHD) ONLY sees resources shared with supervisors ('shared_with_supervisor')
      OR explicitly granted to that supervisor ('has_explicit_supervisor_grant=True').
      Pinning a resource (is_pinned=True) does NOT grant supervisor access.
    - 'lead' sees 'project', 'shared_with_supervisor', and 'lead_only' (NOT 'private' or 'restricted').
    - 'member' and 'viewer' see 'project' and 'shared_with_supervisor', not 'lead_only'.
    """
    if share_scope in ("private", "restricted"):
        return False
    if project_role == "lead":
        return True
    if project_role == "supervisor":
        return share_scope == "shared_with_supervisor" or has_explicit_supervisor_grant
    if project_role in ("member", "viewer"):
        return share_scope in ("project", "shared_with_supervisor")
    return False


def get_db_session(db: Session = Depends(get_db)) -> Session:
    return db
