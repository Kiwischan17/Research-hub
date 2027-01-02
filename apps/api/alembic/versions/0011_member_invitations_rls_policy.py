"""Add allow_researchos_api RLS policy on researchos.member_invitations.

Revision ID: 0011_member_invitations_rls
Revises: 0010_member_invitations
Create Date: 2027-01-02
"""
from alembic import op

revision = "0011_member_invitations_rls"
down_revision = "0010_member_invitations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        DROP POLICY IF EXISTS allow_researchos_api ON researchos.member_invitations;
        CREATE POLICY allow_researchos_api ON researchos.member_invitations
          FOR ALL TO researchos_api USING (true) WITH CHECK (true);
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS allow_researchos_api ON researchos.member_invitations;")
