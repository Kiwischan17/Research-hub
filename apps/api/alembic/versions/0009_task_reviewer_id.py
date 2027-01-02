"""Add reviewer_id column to tasks for separating task assignee (doer) and reviewer (checker).

Revision ID: 0009_task_reviewer_id
Revises: 0008_task_soft_delete
Create Date: 2027-01-02
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0009_task_reviewer_id"
down_revision = "0008_task_soft_delete"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tasks",
        sa.Column("reviewer_id", postgresql.UUID(as_uuid=True), nullable=True),
        schema="researchos",
    )
    op.create_foreign_key(
        "fk_tasks_reviewer_id",
        "tasks",
        "users",
        ["reviewer_id"],
        ["id"],
        source_schema="researchos",
        referent_schema="researchos",
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_tasks_reviewer_id", "tasks", schema="researchos", type_="foreignkey")
    op.drop_column("tasks", "reviewer_id", schema="researchos")
