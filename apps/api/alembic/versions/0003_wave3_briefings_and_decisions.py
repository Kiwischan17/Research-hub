"""Wave 3: Decision Archive records and Scientific Editorial Research Briefings.

Revision ID: 0003_wave3_briefings_decisions
Revises: 0002_hardening_integrity
Create Date: 2026-12-28
"""
from alembic import op

revision = "0003_wave3_briefings_decisions"
down_revision = "0002_hardening_integrity"
branch_labels = None
depends_on = None


WAVE3_SQL = """
CREATE TABLE IF NOT EXISTS researchos.decision_records (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  context             TEXT,
  decision            TEXT NOT NULL,
  rationale           TEXT,
  resource_version_id UUID REFERENCES researchos.resource_versions(id) ON DELETE SET NULL,
  decided_by          UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  decided_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_decision_records_project ON researchos.decision_records(project_id, decided_at DESC);

CREATE TABLE IF NOT EXISTS researchos.research_briefings (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id         UUID NOT NULL REFERENCES researchos.projects(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  period_label       TEXT NOT NULL,
  work_done          TEXT NOT NULL DEFAULT '',
  key_findings       TEXT NOT NULL DEFAULT '',
  blockers           TEXT NOT NULL DEFAULT '',
  decisions_summary  TEXT NOT NULL DEFAULT '',
  guidance_questions TEXT NOT NULL DEFAULT '',
  next_plan          TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'shared')),
  created_by         UUID NOT NULL REFERENCES researchos.users(id) ON DELETE RESTRICT,
  shared_by          UUID REFERENCES researchos.users(id) ON DELETE SET NULL,
  shared_at          TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_research_briefings_project ON researchos.research_briefings(project_id, created_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'researchos_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON researchos.decision_records, researchos.research_briefings TO researchos_api;
  END IF;
END $$;
"""


def upgrade() -> None:
    op.execute(WAVE3_SQL)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS researchos.research_briefings;")
    op.execute("DROP TABLE IF EXISTS researchos.decision_records;")
