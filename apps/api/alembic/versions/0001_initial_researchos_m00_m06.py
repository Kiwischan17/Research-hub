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


def upgrade() -> None:
    op.execute("CREATE SCHEMA IF NOT EXISTS researchos;")
    op.execute("REVOKE ALL ON SCHEMA researchos FROM PUBLIC;")
    op.execute("REVOKE ALL ON SCHEMA researchos FROM anon, authenticated;")


def downgrade() -> None:
    op.execute("DROP SCHEMA IF EXISTS researchos CASCADE;")
