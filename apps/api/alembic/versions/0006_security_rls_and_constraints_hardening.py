"""Security audit remediation: enforce RLS & least-privilege grants across 0003-0005 tables,
revoke PostgREST PUBLIC/anon/authenticated exposure, add cross-project integrity triggers,
FK covering indexes, and safe HTTP(S) URL constraints.

Revision ID: 0006_security_rls_hardening
Revises: 0005_federated_resources
Create Date: 2026-12-29
"""
from alembic import op

revision = "0006_security_rls_hardening"
down_revision = "0005_federated_resources"
branch_labels = None
depends_on = None


SECURITY_HARDENING_SQL = """
-- 1. Ensure least-privilege runtime role exists (safe for fresh CI / staging databases)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'researchos_api') THEN
    CREATE ROLE researchos_api NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA researchos TO researchos_api;
REVOKE ALL ON SCHEMA researchos FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA researchos FROM anon';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA researchos FROM anon';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA researchos FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA researchos FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA researchos FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA researchos FROM authenticated';
  END IF;
END $$;

-- 2. Enforce RLS, revoke PUBLIC table grants, and bind researchos_api policy on ALL schema tables
--    (Covers migrations 0003, 0004, 0005: decision_records, research_briefings,
--     library_entry_permissions, library_edit_requests, resource_permissions,
--     storage_configs, oauth_connections, plus all prior tables.)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname = 'researchos'
  LOOP
    EXECUTE format('REVOKE ALL ON researchos.%I FROM PUBLIC;', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON researchos.%I TO researchos_api;', tbl);
    EXECUTE format('ALTER TABLE researchos.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE researchos.%I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS allow_researchos_api ON researchos.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY allow_researchos_api ON researchos.%I FOR ALL TO researchos_api USING (true) WITH CHECK (true);',
      tbl
    );
  END LOOP;
END $$;

-- Prevent future tables in researchos schema from inheriting PUBLIC / anon / authenticated access
ALTER DEFAULT PRIVILEGES IN SCHEMA researchos REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA researchos GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO researchos_api;

-- 3. Cross-project referential integrity trigger for meeting_minutes -> calendar_events
CREATE OR REPLACE FUNCTION researchos.enforce_meeting_minute_same_project()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = researchos, pg_temp
AS $$
DECLARE
  ev_project UUID;
BEGIN
  SELECT project_id INTO ev_project FROM researchos.calendar_events WHERE id = NEW.event_id;
  IF ev_project IS NULL OR ev_project IS DISTINCT FROM NEW.project_id THEN
    RAISE EXCEPTION 'Meeting minutes event_id must belong to the same project_id';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_meeting_minute_same_project ON researchos.meeting_minutes;
CREATE TRIGGER trg_enforce_meeting_minute_same_project
BEFORE INSERT OR UPDATE OF project_id, event_id ON researchos.meeting_minutes
FOR EACH ROW EXECUTE FUNCTION researchos.enforce_meeting_minute_same_project();

-- 4. Attach set_updated_at() triggers to any new tables from 0003-0005 with updated_at
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT table_name
    FROM information_schema.columns
    WHERE table_schema = 'researchos' AND column_name = 'updated_at'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON researchos.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON researchos.%I FOR EACH ROW EXECUTE FUNCTION researchos.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- 5. Covering Foreign Key Indexes for 0003-0005 security & permission lookup tables
CREATE INDEX IF NOT EXISTS idx_resource_permissions_user_active
  ON researchos.resource_permissions(user_id, resource_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_resource_permissions_granted_by
  ON researchos.resource_permissions(granted_by);

CREATE INDEX IF NOT EXISTS idx_library_entry_perms_user_active
  ON researchos.library_entry_permissions(user_id, library_entry_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_library_edit_requests_requester
  ON researchos.library_edit_requests(requester_id, status);

CREATE INDEX IF NOT EXISTS idx_library_edit_requests_owner
  ON researchos.library_edit_requests(owner_id, status);

CREATE INDEX IF NOT EXISTS idx_storage_configs_connected_by
  ON researchos.storage_configs(connected_by_user_id);

CREATE INDEX IF NOT EXISTS idx_oauth_connections_user_provider
  ON researchos.oauth_connections(user_id, provider);

-- 6. Defense-in-depth URL scheme constraints against stored javascript:/data: XSS payloads
ALTER TABLE researchos.papers
  DROP CONSTRAINT IF EXISTS chk_papers_safe_source_url,
  ADD CONSTRAINT chk_papers_safe_source_url
  CHECK (source_url IS NULL OR source_url ~* '^https?://') NOT VALID;

ALTER TABLE researchos.resources
  DROP CONSTRAINT IF EXISTS chk_resources_safe_external_url,
  ADD CONSTRAINT chk_resources_safe_external_url
  CHECK (external_url IS NULL OR external_url ~* '^https?://') NOT VALID;

ALTER TABLE researchos.resource_versions
  DROP CONSTRAINT IF EXISTS chk_resource_versions_safe_external_url,
  ADD CONSTRAINT chk_resource_versions_safe_external_url
  CHECK (external_url IS NULL OR external_url ~* '^https?://') NOT VALID;

ALTER TABLE researchos.calendar_events
  DROP CONSTRAINT IF EXISTS chk_calendar_events_safe_meeting_url,
  ADD CONSTRAINT chk_calendar_events_safe_meeting_url
  CHECK (meeting_url IS NULL OR meeting_url ~* '^https?://') NOT VALID;
"""


DOWNGRADE_SQL = """
ALTER TABLE researchos.calendar_events DROP CONSTRAINT IF EXISTS chk_calendar_events_safe_meeting_url;
ALTER TABLE researchos.resource_versions DROP CONSTRAINT IF EXISTS chk_resource_versions_safe_external_url;
ALTER TABLE researchos.resources DROP CONSTRAINT IF EXISTS chk_resources_safe_external_url;
ALTER TABLE researchos.papers DROP CONSTRAINT IF EXISTS chk_papers_safe_source_url;
DROP TRIGGER IF EXISTS trg_enforce_meeting_minute_same_project ON researchos.meeting_minutes;
DROP FUNCTION IF EXISTS researchos.enforce_meeting_minute_same_project();
"""


def upgrade() -> None:
    op.execute(SECURITY_HARDENING_SQL)


def downgrade() -> None:
    op.execute(DOWNGRADE_SQL)
