"""Database architecture hardening: search_path, triggers, cycle guards, FK indexes, and Phase 01-06 tables.

Revision ID: 0002_hardening_integrity
Revises: 0001_initial_m00_m06
Create Date: 2026-12-27
"""
from alembic import op

revision = "0002_hardening_integrity"
down_revision = "0001_initial_m00_m06"
branch_labels = None
depends_on = None


HARDENING_SQL = """
-- 1. Fix mutable search_path on functions (Supabase Security Advisor)
CREATE OR REPLACE FUNCTION researchos.immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = researchos, extensions, pg_temp
AS $$
  SELECT extensions.unaccent($1);
$$;

CREATE OR REPLACE FUNCTION researchos.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = researchos, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Missing Phase 01-06 tables
CREATE TABLE IF NOT EXISTS researchos.invitations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email        TEXT NOT NULL,
  workspace_id UUID REFERENCES researchos.workspaces(id) ON DELETE CASCADE,
  project_id   UUID REFERENCES researchos.projects(id) ON DELETE CASCADE,
  role         TEXT NOT NULL CHECK (role IN ('owner', 'lead', 'member', 'supervisor', 'viewer')),
  invited_by   UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at   TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_invitations_email ON researchos.invitations(email, status);

CREATE TABLE IF NOT EXISTS researchos.library_collections (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  created_by  UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_library_collections_project ON researchos.library_collections(project_id);

CREATE TABLE IF NOT EXISTS researchos.paper_private_notes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_entry_id UUID NOT NULL REFERENCES researchos.library_entries(id) ON DELETE CASCADE,
  user_id          UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  body             TEXT NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (library_entry_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_paper_private_notes_user ON researchos.paper_private_notes(user_id);

CREATE TABLE IF NOT EXISTS researchos.resource_supervisor_grants (
  resource_id   UUID NOT NULL REFERENCES researchos.resources(id) ON DELETE CASCADE,
  supervisor_id UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  granted_by    UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (resource_id, supervisor_id)
);
CREATE INDEX IF NOT EXISTS idx_supervisor_grants_user ON researchos.resource_supervisor_grants(supervisor_id);

CREATE TABLE IF NOT EXISTS researchos.task_collaborators (
  task_id UUID NOT NULL REFERENCES researchos.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_task_collaborators_user ON researchos.task_collaborators(user_id);

CREATE TABLE IF NOT EXISTS researchos.task_checklists (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID NOT NULL REFERENCES researchos.tasks(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  is_done    BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_checklists_task ON researchos.task_checklists(task_id, sort_order);

CREATE TABLE IF NOT EXISTS researchos.task_status_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     UUID NOT NULL REFERENCES researchos.tasks(id) ON DELETE CASCADE,
  old_status  TEXT,
  new_status  TEXT NOT NULL,
  changed_by  UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_status_history_task ON researchos.task_status_history(task_id, changed_at DESC);

CREATE TABLE IF NOT EXISTS researchos.push_subscriptions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth_key   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON researchos.push_subscriptions(user_id);

ALTER TABLE researchos.job_queue
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

-- 3. Data Integrity Triggers (Pinned Version Protection, Cycle Prevention, Cross-Project Checks)
CREATE OR REPLACE FUNCTION researchos.protect_pinned_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = researchos, pg_temp
AS $$
BEGIN
  IF OLD.is_pinned_version = TRUE THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Cannot delete a pinned resource version (%)', OLD.id;
    END IF;
    IF TG_OP = 'UPDATE' AND (
      NEW.storage_path IS DISTINCT FROM OLD.storage_path OR
      NEW.checksum_sha256 IS DISTINCT FROM OLD.checksum_sha256 OR
      NEW.external_commit_sha IS DISTINCT FROM OLD.external_commit_sha OR
      NEW.parsed_preview IS DISTINCT FROM OLD.parsed_preview
    ) THEN
      RAISE EXCEPTION 'Cannot mutate immutable fields of a pinned resource version (%)', OLD.id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_pinned_version ON researchos.resource_versions;
CREATE TRIGGER trg_protect_pinned_version
BEFORE UPDATE OR DELETE ON researchos.resource_versions
FOR EACH ROW EXECUTE FUNCTION researchos.protect_pinned_version();

CREATE OR REPLACE FUNCTION researchos.prevent_folder_cycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = researchos, pg_temp
AS $$
DECLARE
  has_cycle BOOLEAN;
  parent_proj UUID;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'Folder cannot be its own parent';
  END IF;
  SELECT project_id INTO parent_proj FROM researchos.resource_folders WHERE id = NEW.parent_id;
  IF parent_proj IS DISTINCT FROM NEW.project_id THEN
    RAISE EXCEPTION 'Parent folder belongs to a different project';
  END IF;
  WITH RECURSIVE anc AS (
    SELECT parent_id FROM researchos.resource_folders WHERE id = NEW.parent_id
    UNION ALL
    SELECT rf.parent_id FROM researchos.resource_folders rf JOIN anc ON rf.id = anc.parent_id WHERE rf.parent_id IS NOT NULL
  )
  SELECT EXISTS (SELECT 1 FROM anc WHERE parent_id = NEW.id) INTO has_cycle;
  IF has_cycle THEN
    RAISE EXCEPTION 'Cycle detected in resource_folders';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_folder_cycle ON researchos.resource_folders;
CREATE TRIGGER trg_prevent_folder_cycle
BEFORE INSERT OR UPDATE OF parent_id ON researchos.resource_folders
FOR EACH ROW EXECUTE FUNCTION researchos.prevent_folder_cycle();

CREATE OR REPLACE FUNCTION researchos.prevent_task_dependency_cycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = researchos, pg_temp
AS $$
DECLARE
  has_cycle BOOLEAN;
  p1 UUID;
  p2 UUID;
BEGIN
  SELECT project_id INTO p1 FROM researchos.tasks WHERE id = NEW.task_id;
  SELECT project_id INTO p2 FROM researchos.tasks WHERE id = NEW.depends_on_task_id;
  IF p1 IS DISTINCT FROM p2 THEN
    RAISE EXCEPTION 'Cross-project task dependency is forbidden';
  END IF;
  WITH RECURSIVE deps AS (
    SELECT depends_on_task_id FROM researchos.task_dependencies WHERE task_id = NEW.depends_on_task_id
    UNION ALL
    SELECT td.depends_on_task_id FROM researchos.task_dependencies td JOIN deps ON td.task_id = deps.depends_on_task_id
  )
  SELECT EXISTS (SELECT 1 FROM deps WHERE depends_on_task_id = NEW.task_id) INTO has_cycle;
  IF has_cycle THEN
    RAISE EXCEPTION 'Cycle detected in task_dependencies';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_task_dep_cycle ON researchos.task_dependencies;
CREATE TRIGGER trg_prevent_task_dep_cycle
BEFORE INSERT OR UPDATE ON researchos.task_dependencies
FOR EACH ROW EXECUTE FUNCTION researchos.prevent_task_dependency_cycle();

CREATE OR REPLACE FUNCTION researchos.enforce_task_same_project()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = researchos, pg_temp
AS $$
DECLARE
  ref_project UUID;
BEGIN
  IF NEW.milestone_id IS NOT NULL THEN
    SELECT project_id INTO ref_project FROM researchos.milestones WHERE id = NEW.milestone_id;
    IF ref_project IS DISTINCT FROM NEW.project_id THEN
      RAISE EXCEPTION 'Task milestone belongs to a different project';
    END IF;
  END IF;
  IF NEW.parent_task_id IS NOT NULL THEN
    IF NEW.parent_task_id = NEW.id THEN
      RAISE EXCEPTION 'Task cannot be its own parent';
    END IF;
    SELECT project_id INTO ref_project FROM researchos.tasks WHERE id = NEW.parent_task_id;
    IF ref_project IS DISTINCT FROM NEW.project_id THEN
      RAISE EXCEPTION 'Parent task belongs to a different project';
    END IF;
  END IF;
  IF NEW.source_comment_id IS NOT NULL THEN
    SELECT t.project_id INTO ref_project
    FROM researchos.comments c
    JOIN researchos.threads t ON t.id = c.thread_id
    WHERE c.id = NEW.source_comment_id;
    IF ref_project IS DISTINCT FROM NEW.project_id THEN
      RAISE EXCEPTION 'Source comment belongs to a different project';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_task_same_project ON researchos.tasks;
CREATE TRIGGER trg_enforce_task_same_project
BEFORE INSERT OR UPDATE OF project_id, milestone_id, parent_task_id, source_comment_id ON researchos.tasks
FOR EACH ROW EXECUTE FUNCTION researchos.enforce_task_same_project();

CREATE OR REPLACE FUNCTION researchos.enforce_review_same_project()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = researchos, pg_temp
AS $$
DECLARE
  ref_project UUID;
BEGIN
  IF NEW.resource_id IS NOT NULL THEN
    SELECT project_id INTO ref_project FROM researchos.resources WHERE id = NEW.resource_id;
    IF ref_project IS DISTINCT FROM NEW.project_id THEN
      RAISE EXCEPTION 'Review resource belongs to a different project';
    END IF;
  END IF;
  IF NEW.resource_version_id IS NOT NULL THEN
    SELECT r.project_id INTO ref_project
    FROM researchos.resource_versions rv
    JOIN researchos.resources r ON r.id = rv.resource_id
    WHERE rv.id = NEW.resource_version_id;
    IF ref_project IS DISTINCT FROM NEW.project_id THEN
      RAISE EXCEPTION 'Review resource version belongs to a different project';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_review_same_project ON researchos.review_requests;
CREATE TRIGGER trg_enforce_review_same_project
BEFORE INSERT OR UPDATE OF project_id, resource_id, resource_version_id ON researchos.review_requests
FOR EACH ROW EXECUTE FUNCTION researchos.enforce_review_same_project();

-- Attach updated_at triggers across all researchos tables that have updated_at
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
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON researchos.%I FOR EACH ROW EXECUTE FUNCTION researchos.set_updated_at();', tbl, tbl);
  END LOOP;
END $$;

-- 4. Covering Indexes for Foreign Keys flagged by Performance Advisor
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON researchos.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_workspace ON researchos.audit_logs(workspace_id);
CREATE INDEX IF NOT EXISTS idx_comments_author ON researchos.comments(author_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON researchos.comments(parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_comments_version ON researchos.comments(resource_version_id);
CREATE INDEX IF NOT EXISTS idx_library_entries_paper ON researchos.library_entries(paper_id);
CREATE INDEX IF NOT EXISTS idx_library_entries_assigned ON researchos.library_entries(assigned_to);
CREATE INDEX IF NOT EXISTS idx_resources_folder ON researchos.resources(folder_id);
CREATE INDEX IF NOT EXISTS idx_resources_current_ver ON researchos.resources(current_version_id);
CREATE INDEX IF NOT EXISTS idx_review_requests_resource ON researchos.review_requests(resource_id);
CREATE INDEX IF NOT EXISTS idx_review_requests_reviewer ON researchos.review_requests(reviewer_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_milestone ON researchos.tasks(milestone_id);
CREATE INDEX IF NOT EXISTS idx_tasks_parent ON researchos.tasks(parent_task_id);
CREATE INDEX IF NOT EXISTS idx_task_deps_depends ON researchos.task_dependencies(depends_on_task_id);

-- 5. Enable RLS & grant researchos_api on all new tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname = 'researchos'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON researchos.%I TO researchos_api;', tbl);
    EXECUTE format('ALTER TABLE researchos.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS allow_researchos_api ON researchos.%I;', tbl);
    EXECUTE format('CREATE POLICY allow_researchos_api ON researchos.%I FOR ALL TO researchos_api USING (true) WITH CHECK (true);', tbl);
  END LOOP;
END $$;
"""


def upgrade() -> None:
    op.execute(HARDENING_SQL)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_prevent_task_dep_cycle ON researchos.task_dependencies;")
    op.execute("DROP TRIGGER IF EXISTS trg_prevent_folder_cycle ON researchos.resource_folders;")
    op.execute("DROP TRIGGER IF EXISTS trg_protect_pinned_version ON researchos.resource_versions;")
