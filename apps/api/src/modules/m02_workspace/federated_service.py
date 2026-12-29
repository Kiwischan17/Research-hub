from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.config import get_settings
from core.security import get_project_role, get_workspace_role
from modules.m00_core.models import Project, User, Workspace
from modules.m02_workspace.models import (
    OAuthConnection,
    Resource,
    ResourceLink,
    ResourcePermission,
    StorageConfig,
)


def resolve_resource_access(
    db: Session,
    resource: Resource,
    user_id: UUID,
) -> tuple[bool, bool, bool, bool, bool]:
    """Return (can_view, can_edit, can_delete, can_share, is_shared_with_me).

    Enforces federated object-level access independently of folder hierarchy:
    - Owner (owner_user_id or created_by) has full view/edit/delete/share.
    - Explicit active ResourcePermission grants view (or edit) and marks shared_with_me.
    - 'private' and 'restricted' NEVER leak to project leads, workspace owners, or supervisors
      without an explicit ResourcePermission.
    - 'supervisor' (GVHD) ONLY sees 'shared_with_supervisor' or explicit ResourcePermission.
    """
    owner_id = resource.owner_user_id or resource.created_by
    is_owner = owner_id == user_id

    perms = db.execute(
        select(ResourcePermission).where(
            ResourcePermission.resource_id == resource.id,
            ResourcePermission.user_id == user_id,
            ResourcePermission.revoked_at.is_(None),
        )
    ).scalars().all()
    has_view_grant = len(perms) > 0
    has_edit_grant = any(p.permission == "edit" for p in perms)

    if is_owner:
        return True, True, True, True, False

    if resource.scope_type == "personal":
        return has_view_grant, has_edit_grant, False, False, has_view_grant

    proj_role = get_project_role(db, resource.project_id, user_id) if resource.project_id else None
    ws_role = get_workspace_role(db, resource.workspace_id, user_id) if resource.workspace_id else None

    if resource.share_scope in ("private", "restricted"):
        return has_view_grant, has_edit_grant, False, False, has_view_grant

    if resource.share_scope == "lead_only":
        can_view = (proj_role == "lead") or has_view_grant
        can_edit = (proj_role == "lead") or has_edit_grant
        return can_view, can_edit, (proj_role == "lead"), (proj_role == "lead"), has_view_grant

    if resource.share_scope == "shared_with_supervisor":
        can_view = (proj_role in ("lead", "member", "viewer", "supervisor")) or has_view_grant
        can_edit = (proj_role == "lead") or has_edit_grant
        return can_view, can_edit, (proj_role == "lead"), (proj_role == "lead"), has_view_grant

    if resource.share_scope == "workspace":
        can_view = (ws_role is not None) or has_view_grant
        can_edit = (ws_role in ("owner", "admin")) or has_edit_grant
        return can_view, can_edit, (ws_role in ("owner", "admin")), (ws_role in ("owner", "admin")), has_view_grant

    # Default 'project' shared scope: supervisor does NOT implicitly see all project resources
    if proj_role == "supervisor":
        return has_view_grant, has_edit_grant, False, False, has_view_grant

    can_view = (proj_role in ("lead", "member", "viewer")) or has_view_grant
    can_edit = (proj_role == "lead") or has_edit_grant
    return can_view, can_edit, (proj_role == "lead"), (proj_role == "lead"), has_view_grant


def grant_resource_permission(
    db: Session,
    *,
    resource_id: UUID,
    user_id: UUID,
    permission: str,
    grant_source: str,
    source_entity_id: UUID | None,
    granted_by: UUID,
) -> None:
    """Idempotently grant view/edit permission tied to a specific grant_source & source_entity_id."""
    existing = db.execute(
        select(ResourcePermission).where(
            ResourcePermission.resource_id == resource_id,
            ResourcePermission.user_id == user_id,
            ResourcePermission.grant_source == grant_source,
            ResourcePermission.source_entity_id == source_entity_id,
            ResourcePermission.revoked_at.is_(None),
        )
    ).scalar_one_or_none()
    if existing is not None:
        if permission == "edit" and existing.permission != "edit":
            existing.permission = "edit"
        return
    db.add(
        ResourcePermission(
            resource_id=resource_id,
            user_id=user_id,
            permission=permission,
            grant_source=grant_source,
            source_entity_id=source_entity_id,
            granted_by=granted_by,
        )
    )


def revoke_source_permissions(
    db: Session,
    *,
    source_entity_id: UUID,
    grant_source: str,
    revoked_by: UUID,
    resource_id: UUID | None = None,
    user_id: UUID | None = None,
) -> None:
    """Revoke ONLY permissions derived from a specific source (preserving direct or other grants)."""
    stmt = select(ResourcePermission).where(
        ResourcePermission.source_entity_id == source_entity_id,
        ResourcePermission.grant_source == grant_source,
        ResourcePermission.revoked_at.is_(None),
    )
    if resource_id is not None:
        stmt = stmt.where(ResourcePermission.resource_id == resource_id)
    if user_id is not None:
        stmt = stmt.where(ResourcePermission.user_id == user_id)
    now = datetime.now(timezone.utc)
    for perm in db.execute(stmt).scalars().all():
        perm.revoked_at = now
        perm.revoked_by = revoked_by


def get_or_build_storage_status(
    db: Session,
    *,
    scope_type: str,
    workspace_id: UUID | None,
    project_id: UUID | None,
) -> dict:
    """Resolve effective storage configuration (project inherits workspace unless overridden)."""
    settings = get_settings()
    oauth_ready = bool(getattr(settings, "google_client_id", ""))

    cfg = None
    inherited_from_workspace = False
    if scope_type == "project" and project_id is not None:
        proj_cfg = db.execute(
            select(StorageConfig).where(StorageConfig.scope_type == "project", StorageConfig.project_id == project_id)
        ).scalar_one_or_none()
        proj = db.get(Project, project_id)
        if proj_cfg and not proj_cfg.inherit_workspace:
            cfg = proj_cfg
        elif proj and proj.workspace_id:
            ws_cfg = db.execute(
                select(StorageConfig).where(
                    StorageConfig.scope_type == "workspace", StorageConfig.workspace_id == proj.workspace_id
                )
            ).scalar_one_or_none()
            if ws_cfg:
                cfg = ws_cfg
                inherited_from_workspace = True
            else:
                cfg = proj_cfg
        else:
            cfg = proj_cfg
    elif scope_type == "workspace" and workspace_id is not None:
        cfg = db.execute(
            select(StorageConfig).where(StorageConfig.scope_type == "workspace", StorageConfig.workspace_id == workspace_id)
        ).scalar_one_or_none()

    if cfg is None:
        return {
            "scope_type": scope_type,
            "workspace_id": workspace_id,
            "project_id": project_id,
            "inherit_workspace": scope_type == "project",
            "inherited_from_workspace": False,
            "provider": "researchos",
            "drive_kind": None,
            "drive_id": None,
            "drive_name": None,
            "root_folder_id": None,
            "root_folder_name": None,
            "connected_account_email": None,
            "connection_status": "not_configured",
            "quota_used_bytes": None,
            "quota_limit_bytes": None,
            "oauth_available": oauth_ready,
        }

    return {
        "scope_type": scope_type,
        "workspace_id": cfg.workspace_id or workspace_id,
        "project_id": cfg.project_id or project_id,
        "inherit_workspace": cfg.inherit_workspace if scope_type == "project" else False,
        "inherited_from_workspace": inherited_from_workspace,
        "provider": cfg.provider,
        "drive_kind": cfg.drive_kind,
        "drive_id": cfg.drive_id,
        "drive_name": cfg.drive_name,
        "root_folder_id": cfg.root_folder_id,
        "root_folder_name": cfg.root_folder_name,
        "connected_account_email": cfg.connected_account_email,
        "connection_status": cfg.connection_status,
        "quota_used_bytes": cfg.quota_used_bytes,
        "quota_limit_bytes": cfg.quota_limit_bytes,
        "oauth_available": oauth_ready,
    }


def active_link_count(db: Session, resource_id: UUID) -> int:
    rows = db.execute(
        select(ResourceLink.id).where(ResourceLink.target_type == "resource", ResourceLink.target_id == resource_id)
    ).scalars().all()
    return len(rows)
