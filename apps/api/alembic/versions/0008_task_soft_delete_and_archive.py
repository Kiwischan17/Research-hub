"""Add is_archived and deleted_at columns to tasks for soft-delete and archive lifecycle.

Revision ID: 0008_task_soft_delete
Revises: 0007_library_entry_scopes
Create Date: 2027-01-02
"""
from alembic import op
import sqlalchemy as sa

revision = "0008_task_soft_delete"
down_revision = "0007_library_entry_scopes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tasks",
        sa.Column("is_archived", sa.Boolean(), server_default="false", nullable=False),
        schema="researchos",
    )
    op.add_column(
        "tasks",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        schema="researchos",
    )


def downgrade() -> None:
    op.drop_column("tasks", "deleted_at", schema="researchos")
    op.drop_column("tasks", "is_archived", schema="researchos")
