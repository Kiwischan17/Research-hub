"""M01 Contextual Permissions & Edit Access Request.

Revision ID: 0004_m01_library_permissions
Revises: 0003_wave3_briefings_decisions
Create Date: 2026-12-29
"""
from alembic import op

revision = "0004_m01_library_permissions"
down_revision = "0003_wave3_briefings_decisions"
branch_labels = None
depends_on = None


M01_PERMS_SQL = """
CREATE TABLE IF NOT EXISTS researchos.library_entry_permissions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_entry_id UUID NOT NULL REFERENCES researchos.library_entries(id) ON DELETE CASCADE,
  user_id          UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  granted_by       UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  permission       VARCHAR(24) NOT NULL DEFAULT 'edit' CHECK (permission IN ('edit')),
  revoked_at       TIMESTAMPTZ,
  revoked_by       UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lib_entry_perms_entry
  ON researchos.library_entry_permissions(library_entry_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_lib_entry_perms_active
  ON researchos.library_entry_permissions(library_entry_id, user_id)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS researchos.library_edit_requests (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_entry_id UUID NOT NULL REFERENCES researchos.library_entries(id) ON DELETE CASCADE,
  requester_id     UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  owner_id         UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  reason           TEXT,
  status           VARCHAR(24) NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by       UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  decided_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lib_edit_requests_entry
  ON researchos.library_edit_requests(library_entry_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_lib_edit_requests_pending
  ON researchos.library_edit_requests(library_entry_id, requester_id)
  WHERE status = 'pending';
"""


def upgrade() -> None:
    op.execute(M01_PERMS_SQL)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS researchos.library_edit_requests;")
    op.execute("DROP TABLE IF EXISTS researchos.library_entry_permissions;")
