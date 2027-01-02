"""Add member_invitations table with RLS and least-privilege grants for accept/decline invite flow.

Revision ID: 0010_member_invitations
Revises: 0009_task_reviewer_id
Create Date: 2027-01-02
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0010_member_invitations"
down_revision = "0009_task_reviewer_id"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "member_invitations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("scope_type", sa.String(length=20), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("invitee_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("role", sa.String(length=24), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column("invited_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["workspace_id"], ["researchos.workspaces.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["project_id"], ["researchos.projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["invitee_user_id"], ["researchos.users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["invited_by"], ["researchos.users.id"], ondelete="CASCADE"),
        schema="researchos",
    )
    op.create_index("ix_member_invitations_invitee_status", "member_invitations", ["invitee_user_id", "status"], schema="researchos")
    op.create_index("ix_member_invitations_project_status", "member_invitations", ["project_id", "status"], schema="researchos")

    op.execute(
        """
        ALTER TABLE researchos.member_invitations ENABLE ROW LEVEL SECURITY;
        ALTER TABLE researchos.member_invitations FORCE ROW LEVEL SECURITY;
        REVOKE ALL ON TABLE researchos.member_invitations FROM PUBLIC;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE researchos.member_invitations TO researchos_api;
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            REVOKE ALL ON TABLE researchos.member_invitations FROM anon;
          END IF;
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            REVOKE ALL ON TABLE researchos.member_invitations FROM authenticated;
          END IF;
        END $$;
        """
    )


def downgrade() -> None:
    op.drop_index("ix_member_invitations_project_status", table_name="member_invitations", schema="researchos")
    op.drop_index("ix_member_invitations_invitee_status", table_name="member_invitations", schema="researchos")
    op.drop_table("member_invitations", schema="researchos")
