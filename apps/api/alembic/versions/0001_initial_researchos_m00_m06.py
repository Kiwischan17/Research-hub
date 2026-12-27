"""Initial ResearchOS M00-M06 schema with isolated researchos schema and RLS.

Revision ID: 0001_initial_m00_m06
Revises:
Create Date: 2026-12-27
"""
from alembic import op

revision = "0001_initial_m00_m06"
down_revision = None
branch_labels = None
depends_on = None

INITIAL_SCHEMA_SQL = """
CREATE SCHEMA IF NOT EXISTS researchos;
CREATE SCHEMA IF NOT EXISTS extensions;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION researchos.immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE PARALLEL SAFE STRICT
SET search_path = extensions, pg_temp
AS $$
  SELECT extensions.unaccent('extensions.unaccent', $1);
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

-- M00 — SYSTEM CORE
CREATE TABLE IF NOT EXISTS researchos.users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  full_name       TEXT NOT NULL,
  avatar_url      TEXT,
  is_system_admin BOOLEAN NOT NULL DEFAULT FALSE,
  preferences     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS researchos.workspaces (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  description TEXT,
  owner_id    UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  archived_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_workspaces_owner ON researchos.workspaces(owner_id);

CREATE TABLE IF NOT EXISTS researchos.workspace_members (
  workspace_id UUID NOT NULL REFERENCES researchos.workspaces(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  role         TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON researchos.workspace_members(user_id);

CREATE TABLE IF NOT EXISTS researchos.projects (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES researchos.workspaces(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL,
  description  TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by   UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  archived_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_projects_workspace ON researchos.projects(workspace_id);
CREATE INDEX IF NOT EXISTS idx_projects_created_by ON researchos.projects(created_by);

CREATE TABLE IF NOT EXISTS researchos.project_members (
  project_id UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('lead', 'member', 'supervisor', 'viewer')),
  invited_by UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_project_members_user ON researchos.project_members(user_id);

CREATE TABLE IF NOT EXISTS researchos.external_connections (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  provider                TEXT NOT NULL CHECK (provider IN ('google', 'github')),
  provider_account_id     TEXT NOT NULL,
  scopes                  TEXT[] NOT NULL DEFAULT '{}',
  encrypted_access_token  TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  expires_at              TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider, provider_account_id)
);
CREATE INDEX IF NOT EXISTS idx_external_connections_user ON researchos.external_connections(user_id);

CREATE TABLE IF NOT EXISTS researchos.audit_logs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id     UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  workspace_id UUID REFERENCES researchos.workspaces(id) ON DELETE SET NULL,
  project_id   UUID REFERENCES researchos.projects(id) ON DELETE SET NULL,
  action       TEXT NOT NULL,
  target_type  TEXT NOT NULL,
  target_id    UUID,
  metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_project_time ON researchos.audit_logs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON researchos.audit_logs(actor_id, created_at DESC);

-- M01 — RESEARCH LIBRARY
CREATE TABLE IF NOT EXISTS researchos.papers (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doi            TEXT UNIQUE,
  title          TEXT NOT NULL,
  authors        JSONB NOT NULL DEFAULT '[]'::jsonb,
  venue          TEXT,
  published_year INT,
  abstract       TEXT,
  source_url     TEXT,
  bibtex         TEXT,
  metadata       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS researchos.library_entries (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id       UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  paper_id         UUID NOT NULL REFERENCES researchos.papers(id) ON DELETE RESTRICT,
  added_by         UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  assigned_to      UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  reading_status   TEXT NOT NULL DEFAULT 'unread' CHECK (reading_status IN ('unread', 'reading', 'synthesized')),
  tags             TEXT[] NOT NULL DEFAULT '{}',
  is_pinned        BOOLEAN NOT NULL DEFAULT FALSE,
  pdf_storage_path TEXT,
  private_notes    TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, paper_id)
);
CREATE INDEX IF NOT EXISTS idx_library_entries_project ON researchos.library_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_library_entries_assigned ON researchos.library_entries(assigned_to);

CREATE TABLE IF NOT EXISTS researchos.literature_matrix_rows (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_entry_id UUID NOT NULL REFERENCES researchos.library_entries(id) ON DELETE CASCADE,
  project_id       UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  research_gap     TEXT,
  methodology      TEXT,
  dataset_used     TEXT,
  key_findings     TEXT,
  custom_columns   JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by       UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (library_entry_id)
);
CREATE INDEX IF NOT EXISTS idx_matrix_rows_project ON researchos.literature_matrix_rows(project_id);

-- M02 — RESEARCH WORKSPACE
CREATE TABLE IF NOT EXISTS researchos.resource_folders (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  parent_id  UUID REFERENCES researchos.resource_folders(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resource_folders_project ON researchos.resource_folders(project_id);

CREATE TABLE IF NOT EXISTS researchos.resources (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id         UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  folder_id          UUID REFERENCES researchos.resource_folders(id) ON DELETE SET NULL,
  kind               TEXT NOT NULL DEFAULT 'resource' CHECK (kind IN ('resource', 'result')),
  resource_type      TEXT NOT NULL CHECK (resource_type IN ('notebook', 'code', 'dataset', 'pdf', 'doc', 'sheet', 'slide', 'image', 'link', 'other')),
  title              TEXT NOT NULL,
  description        TEXT,
  external_provider  TEXT CHECK (external_provider IN ('github', 'gdrive', 'colab', 'other')),
  external_url       TEXT,
  external_file_id   TEXT,
  share_scope        TEXT NOT NULL DEFAULT 'project' CHECK (share_scope IN ('project', 'lead_only', 'shared_with_supervisor')),
  is_pinned          BOOLEAN NOT NULL DEFAULT FALSE,
  current_version_id UUID,
  created_by         UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  archived_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resources_project ON researchos.resources(project_id) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_resources_folder ON researchos.resources(folder_id);

CREATE TABLE IF NOT EXISTS researchos.resource_versions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id         UUID NOT NULL REFERENCES researchos.resources(id) ON DELETE CASCADE,
  version_label       TEXT NOT NULL,
  is_pinned_version   BOOLEAN NOT NULL DEFAULT FALSE,
  storage_path        TEXT,
  file_size_bytes     BIGINT,
  checksum_sha256     TEXT,
  external_commit_sha TEXT,
  parsed_preview      JSONB,
  created_by          UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resource_versions_resource ON researchos.resource_versions(resource_id, created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_schema = 'researchos'
      AND table_name = 'resources'
      AND constraint_name = 'fk_resources_current_version'
  ) THEN
    ALTER TABLE researchos.resources
      ADD CONSTRAINT fk_resources_current_version
      FOREIGN KEY (current_version_id) REFERENCES researchos.resource_versions(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS researchos.resource_links (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  source_id   UUID NOT NULL,
  target_type TEXT NOT NULL,
  target_id   UUID NOT NULL,
  relation    TEXT NOT NULL,
  created_by  UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resource_links_source ON researchos.resource_links(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_resource_links_target ON researchos.resource_links(target_type, target_id);

CREATE TABLE IF NOT EXISTS researchos.research_issues (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id         UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  code               TEXT NOT NULL,
  title              TEXT NOT NULL,
  context            TEXT,
  research_question  TEXT,
  options_considered JSONB NOT NULL DEFAULT '[]'::jsonb,
  conclusion         TEXT,
  status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'discussing', 'waiting_supervisor', 'resolved')),
  owner_id           UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  created_by         UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_research_issues_project ON researchos.research_issues(project_id, status);

CREATE TABLE IF NOT EXISTS researchos.review_requests (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  resource_id         UUID REFERENCES researchos.resources(id) ON DELETE SET NULL,
  resource_version_id UUID REFERENCES researchos.resource_versions(id) ON DELETE SET NULL,
  title               TEXT NOT NULL,
  scope_note          TEXT,
  requester_id        UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  reviewer_id         UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'changes_requested', 'approved')),
  due_at              TIMESTAMPTZ,
  conclusion          TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_review_requests_project ON researchos.review_requests(project_id, status);
CREATE INDEX IF NOT EXISTS idx_review_requests_reviewer ON researchos.review_requests(reviewer_id, status);

CREATE TABLE IF NOT EXISTS researchos.threads (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('resource', 'issue', 'review', 'meeting')),
  entity_id   UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id)
);
CREATE INDEX IF NOT EXISTS idx_threads_project ON researchos.threads(project_id);

CREATE TABLE IF NOT EXISTS researchos.comments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id           UUID NOT NULL REFERENCES researchos.threads(id) ON DELETE CASCADE,
  parent_comment_id   UUID REFERENCES researchos.comments(id) ON DELETE CASCADE,
  author_id           UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  resource_version_id UUID REFERENCES researchos.resource_versions(id) ON DELETE SET NULL,
  anchor_json         JSONB,
  body                TEXT NOT NULL,
  is_resolved         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_comments_thread ON researchos.comments(thread_id, created_at);

-- M03 — RESEARCH MANAGEMENT
CREATE TABLE IF NOT EXISTS researchos.milestones (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT,
  due_at      TIMESTAMPTZ,
  status      TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'achieved', 'missed')),
  created_by  UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_milestones_project ON researchos.milestones(project_id, due_at);

CREATE TABLE IF NOT EXISTS researchos.tasks (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  milestone_id      UUID REFERENCES researchos.milestones(id) ON DELETE SET NULL,
  parent_task_id    UUID REFERENCES researchos.tasks(id) ON DELETE CASCADE,
  source_comment_id UUID REFERENCES researchos.comments(id) ON DELETE SET NULL,
  title             TEXT NOT NULL,
  description       TEXT,
  status            TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'in_review', 'done', 'blocked', 'cancelled')),
  priority          TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  size              TEXT CHECK (size IN ('XS', 'S', 'M', 'L', 'XL')),
  assignee_id       UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  created_by        UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  start_at          TIMESTAMPTZ,
  due_at            TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON researchos.tasks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee_due ON researchos.tasks(assignee_id, due_at) WHERE status NOT IN ('done', 'cancelled');

CREATE TABLE IF NOT EXISTS researchos.task_dependencies (
  task_id            UUID NOT NULL REFERENCES researchos.tasks(id) ON DELETE CASCADE,
  depends_on_task_id UUID NOT NULL REFERENCES researchos.tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id)
);

-- M04 — CALENDAR & SCHEDULING
CREATE TABLE IF NOT EXISTS researchos.calendar_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      UUID REFERENCES researchos.projects(id) ON DELETE CASCADE,
  organizer_id    UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  title           TEXT NOT NULL,
  event_type      TEXT NOT NULL CHECK (event_type IN ('meeting', 'milestone', 'personal')),
  start_at        TIMESTAMPTZ NOT NULL,
  end_at          TIMESTAMPTZ NOT NULL,
  location        TEXT,
  meeting_url     TEXT,
  google_event_id TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);
CREATE INDEX IF NOT EXISTS idx_calendar_events_project_time ON researchos.calendar_events(project_id, start_at);

CREATE TABLE IF NOT EXISTS researchos.availability_polls (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  organizer_id      UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  title             TEXT NOT NULL,
  candidate_slots   JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_user_ids UUID[] NOT NULL DEFAULT '{}',
  status            TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'finalized', 'cancelled')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_availability_polls_project ON researchos.availability_polls(project_id);

CREATE TABLE IF NOT EXISTS researchos.poll_responses (
  poll_id         UUID NOT NULL REFERENCES researchos.availability_polls(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  available_slots JSONB NOT NULL DEFAULT '[]'::jsonb,
  responded_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);

CREATE TABLE IF NOT EXISTS researchos.meeting_minutes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id            UUID NOT NULL UNIQUE REFERENCES researchos.calendar_events(id) ON DELETE CASCADE,
  project_id          UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  agenda              TEXT,
  notes               TEXT,
  supervisor_feedback TEXT,
  decisions           JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by          UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- M05 — NOTIFICATIONS & JOB QUEUE
CREATE TABLE IF NOT EXISTS researchos.notifications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES researchos.users(id) ON DELETE CASCADE,
  project_id    UUID REFERENCES researchos.projects(id) ON DELETE CASCADE,
  category      TEXT NOT NULL CHECK (category IN ('inbox_action', 'update')),
  event_type    TEXT NOT NULL,
  title         TEXT NOT NULL,
  body          TEXT,
  target_type   TEXT,
  target_id     UUID,
  read_at       TIMESTAMPTZ,
  resolved_at   TIMESTAMPTZ,
  snoozed_until TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_inbox ON researchos.notifications(user_id, category, created_at DESC) WHERE resolved_at IS NULL;

CREATE TABLE IF NOT EXISTS researchos.notification_preferences (
  user_id           UUID PRIMARY KEY REFERENCES researchos.users(id) ON DELETE CASCADE,
  email_enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  push_enabled      BOOLEAN NOT NULL DEFAULT FALSE,
  digest_frequency  TEXT NOT NULL DEFAULT 'daily' CHECK (digest_frequency IN ('realtime', 'daily', 'weekly', 'off')),
  quiet_hours_start TIME,
  quiet_hours_end   TIME,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS researchos.job_queue (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type     TEXT NOT NULL,
  payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  attempts     INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  run_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at    TIMESTAMPTZ,
  last_error   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_job_queue_pending ON researchos.job_queue(run_at) WHERE status = 'pending';

-- M06 — GLOBAL SEARCH
CREATE TABLE IF NOT EXISTS researchos.search_documents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    UUID REFERENCES researchos.projects(id) ON DELETE CASCADE,
  entity_type   TEXT NOT NULL,
  entity_id     UUID NOT NULL,
  share_scope   TEXT NOT NULL DEFAULT 'project',
  title         TEXT NOT NULL,
  body_text     TEXT NOT NULL DEFAULT '',
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', researchos.immutable_unaccent(coalesce(title, ''))), 'A') ||
    setweight(to_tsvector('simple', researchos.immutable_unaccent(coalesce(body_text, ''))), 'B')
  ) STORED,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id)
);
CREATE INDEX IF NOT EXISTS idx_search_documents_fts ON researchos.search_documents USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_search_documents_trgm ON researchos.search_documents USING GIN (researchos.immutable_unaccent(title) extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_search_documents_project ON researchos.search_documents(project_id, share_scope);

-- SECURITY: Isolated schema + role + RLS
DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'researchos_api') THEN
    CREATE ROLE researchos_api NOLOGIN;
  END IF;
  REVOKE ALL ON SCHEMA researchos FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA researchos FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA researchos FROM authenticated';
  END IF;
  GRANT USAGE ON SCHEMA researchos, extensions TO researchos_api;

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
    op.execute(INITIAL_SCHEMA_SQL)


def downgrade() -> None:
    op.execute("DROP SCHEMA IF EXISTS researchos CASCADE;")
