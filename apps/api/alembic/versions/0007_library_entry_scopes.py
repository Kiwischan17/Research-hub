"""Add scope_type, owner_user_id, and workspace_id to library_entries and allow
nullable project_id on library_entries and literature_matrix_rows for personal
and workspace library scopes.

Revision ID: 0007_library_entry_scopes
Revises: 0006_security_rls_hardening
Create Date: 2027-01-02
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0007_library_entry_scopes"
down_revision = "0006_security_rls_hardening"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "library_entries",
        sa.Column("scope_type", sa.String(length=24), server_default="project", nullable=False),
        schema="researchos",
    )
    op.add_column(
        "library_entries",
        sa.Column("owner_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        schema="researchos",
    )
    op.add_column(
        "library_entries",
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=True),
        schema="researchos",
    )
    op.create_foreign_key(
        "fk_library_entries_owner_user_id",
        "library_entries",
        "users",
        ["owner_user_id"],
        ["id"],
        source_schema="researchos",
        referent_schema="researchos",
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        "fk_library_entries_workspace_id",
        "library_entries",
        "workspaces",
        ["workspace_id"],
        ["id"],
        source_schema="researchos",
        referent_schema="researchos",
        ondelete="CASCADE",
    )
    op.create_index(
        "ix_library_entries_scope_owner",
        "library_entries",
        ["scope_type", "owner_user_id"],
        unique=False,
        schema="researchos",
    )
    op.create_index(
        "ix_library_entries_workspace_id",
        "library_entries",
        ["workspace_id"],
        unique=False,
        schema="researchos",
    )
    op.alter_column(
        "library_entries",
        "project_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=True,
        schema="researchos",
    )
    op.alter_column(
        "literature_matrix_rows",
        "project_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=True,
        schema="researchos",
    )


def downgrade() -> None:
    op.alter_column(
        "literature_matrix_rows",
        "project_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
        schema="researchos",
    )
    op.alter_column(
        "library_entries",
        "project_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
        schema="researchos",
    )
    op.drop_index("ix_library_entries_workspace_id", table_name="library_entries", schema="researchos")
    op.drop_index("ix_library_entries_scope_owner", table_name="library_entries", schema="researchos")
    op.drop_constraint("fk_library_entries_workspace_id", "library_entries", schema="researchos", type_="foreignkey")
    op.drop_constraint("fk_library_entries_owner_user_id", "library_entries", schema="researchos", type_="foreignkey")
    op.drop_column("library_entries", "workspace_id", schema="researchos")
    op.drop_column("library_entries", "owner_user_id", schema="researchos")
    op.drop_column("library_entries", "scope_type", schema="researchos")
