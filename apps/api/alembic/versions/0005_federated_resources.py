"""Unified Distributed (Federated) Resource Management & Central Storage Configuration.

Revision ID: 0005_federated_resources
Revises: 0004_m01_library_permissions
Create Date: 2026-12-29
"""
from alembic import op

revision = "0005_federated_resources"
down_revision = "0004_m01_library_permissions"
branch_labels = None
depends_on = None


FEDERATED_SQL = """
-- 1. Extend resource_folders for multi-scope (personal/workspace/project) & external folder mapping
ALTER TABLE researchos.resource_folders
  ALTER COLUMN project_id DROP NOT NULL;

ALTER TABLE researchos.resource_folders
  ADD COLUMN IF NOT EXISTS scope_type VARCHAR(24) NOT NULL DEFAULT 'project',
  ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES researchos.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES researchos.workspaces(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS storage_folder_id TEXT;

CREATE INDEX IF NOT EXISTS idx_resource_folders_scope
  ON researchos.resource_folders(scope_type, workspace_id, project_id, owner_user_id);

-- 2. Extend resources for federated ownership, storage provider, availability & private/restricted scopes
ALTER TABLE researchos.resources
  ALTER COLUMN project_id DROP NOT NULL;

ALTER TABLE researchos.resources
  ADD COLUMN IF NOT EXISTS scope_type VARCHAR(24) NOT NULL DEFAULT 'project',
  ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES researchos.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES researchos.workspaces(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS storage_provider VARCHAR(32) NOT NULL DEFAULT 'researchos',
  ADD COLUMN IF NOT EXISTS storage_owner_id UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS mime_type TEXT,
  ADD COLUMN IF NOT EXISTS availability_status VARCHAR(32) NOT NULL DEFAULT 'available';

ALTER TABLE researchos.resources
  DROP CONSTRAINT IF EXISTS resources_share_scope_check;

ALTER TABLE researchos.resources
  ADD CONSTRAINT resources_share_scope_check
  CHECK (share_scope IN ('private', 'restricted', 'project', 'workspace', 'lead_only', 'shared_with_supervisor'));

CREATE INDEX IF NOT EXISTS idx_resources_scope
  ON researchos.resources(scope_type, workspace_id, project_id, owner_user_id)
  WHERE archived_at IS NULL;

-- 3. Extend resource_versions for draft/submitted/review lifecycle & per-version external links
ALTER TABLE researchos.resource_versions
  ADD COLUMN IF NOT EXISTS submission_state VARCHAR(32) NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS mime_type TEXT,
  ADD COLUMN IF NOT EXISTS storage_provider VARCHAR(32),
  ADD COLUMN IF NOT EXISTS external_file_id TEXT,
  ADD COLUMN IF NOT EXISTS external_url TEXT;

-- 4. Deduplicate & enforce uniqueness on resource_links
CREATE UNIQUE INDEX IF NOT EXISTS uq_resource_links_tuple
  ON researchos.resource_links(source_type, source_id, target_type, target_id, relation);

-- 5. Per-object federated permissions with grant_source tracking
CREATE TABLE IF NOT EXISTS researchos.resource_permissions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id      UUID NOT NULL REFERENCES researchos.resources(id) ON DELETE CASCADE,
  user_id          UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  permission       VARCHAR(24) NOT NULL DEFAULT 'view' CHECK (permission IN ('view', 'edit')),
  grant_source     VARCHAR(32) NOT NULL DEFAULT 'direct'
                   CHECK (grant_source IN ('direct', 'task_assignee', 'task_collaborator', 'review_request', 'guidance', 'meeting', 'shared_scope')),
  source_entity_id UUID,
  granted_by       UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  revoked_at       TIMESTAMPTZ,
  revoked_by       UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resource_perms_resource
  ON researchos.resource_permissions(resource_id, user_id)
  WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_resource_perms_active
  ON researchos.resource_permissions(resource_id, user_id, grant_source, COALESCE(source_entity_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE revoked_at IS NULL;

-- 6. Central Storage Configuration (per workspace or project)
CREATE TABLE IF NOT EXISTS researchos.storage_configs (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type               VARCHAR(24) NOT NULL CHECK (scope_type IN ('workspace', 'project')),
  workspace_id             UUID REFERENCES researchos.workspaces(id) ON DELETE CASCADE,
  project_id               UUID REFERENCES researchos.projects(id) ON DELETE CASCADE,
  inherit_workspace        BOOLEAN NOT NULL DEFAULT TRUE,
  provider                 VARCHAR(32) NOT NULL DEFAULT 'researchos' CHECK (provider IN ('researchos', 'gdrive')),
  drive_kind               VARCHAR(24) CHECK (drive_kind IN ('my_drive', 'shared_drive')),
  drive_id                 TEXT,
  drive_name               TEXT,
  root_folder_id           TEXT,
  root_folder_name         TEXT,
  connected_account_email  TEXT,
  connected_by_user_id     UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  connection_status        VARCHAR(32) NOT NULL DEFAULT 'not_configured',
  quota_used_bytes         BIGINT,
  quota_limit_bytes        BIGINT,
  verified_at              TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_storage_configs_workspace
  ON researchos.storage_configs(workspace_id)
  WHERE scope_type = 'workspace' AND workspace_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_storage_configs_project
  ON researchos.storage_configs(project_id)
  WHERE scope_type = 'project' AND project_id IS NOT NULL;

-- 7. User OAuth Connections (minimal drive.file scope metadata; tokens never exposed to frontend)
CREATE TABLE IF NOT EXISTS researchos.oauth_connections (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  provider       VARCHAR(32) NOT NULL CHECK (provider IN ('google_drive')),
  account_email  TEXT,
  scopes         TEXT[] NOT NULL DEFAULT '{}',
  status         VARCHAR(32) NOT NULL DEFAULT 'not_configured',
  encrypted_meta JSONB NOT NULL DEFAULT '{}',
  expires_at     TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_oauth_connections_user_provider
  ON researchos.oauth_connections(user_id, provider);
"""


def upgrade() -> None:
    op.execute(FEDERATED_SQL)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS researchos.oauth_connections;")
    op.execute("DROP TABLE IF EXISTS researchos.storage_configs;")
    op.execute("DROP TABLE IF EXISTS researchos.resource_permissions;")
