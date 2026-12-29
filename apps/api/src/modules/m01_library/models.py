from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from core.db import Base


class Paper(Base):
    __tablename__ = "papers"
    __table_args__ = {"schema": "researchos"}

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    doi: Mapped[str | None] = mapped_column(Text, unique=True, nullable=True)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    authors: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    venue: Mapped[str | None] = mapped_column(Text, nullable=True)
    published_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    abstract: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    bibtex: Mapped[str | None] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[dict] = mapped_column("metadata", JSONB, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LibraryEntry(Base):
    __tablename__ = "library_entries"
    __table_args__ = {"schema": "researchos"}

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    scope_type: Mapped[str] = mapped_column(String(24), default="project", nullable=False)
    owner_user_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=True)
    workspace_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.workspaces.id"), nullable=True)
    project_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.projects.id"), nullable=True)
    paper_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.papers.id"), nullable=False)
    added_by: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=False)
    assigned_to: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=True)
    reading_status: Mapped[str] = mapped_column(String(32), default="unread", nullable=False)
    tags: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, nullable=False)
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pdf_storage_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    private_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LiteratureMatrixRow(Base):
    __tablename__ = "literature_matrix_rows"
    __table_args__ = {"schema": "researchos"}

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    library_entry_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.library_entries.id"), unique=True, nullable=False)
    project_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.projects.id"), nullable=True)
    research_gap: Mapped[str | None] = mapped_column(Text, nullable=True)
    methodology: Mapped[str | None] = mapped_column(Text, nullable=True)
    dataset_used: Mapped[str | None] = mapped_column(Text, nullable=True)
    key_findings: Mapped[str | None] = mapped_column(Text, nullable=True)
    custom_columns: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    updated_by: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LibraryEntryPermission(Base):
    __tablename__ = "library_entry_permissions"
    __table_args__ = {"schema": "researchos"}

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    library_entry_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.library_entries.id"), nullable=False)
    user_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=False)
    granted_by: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=False)
    permission: Mapped[str] = mapped_column(String(24), default="edit", nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_by: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LibraryEditRequest(Base):
    __tablename__ = "library_edit_requests"
    __table_args__ = {"schema": "researchos"}

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, default=uuid4)
    library_entry_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.library_entries.id"), nullable=False)
    requester_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=False)
    owner_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    decided_by: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("researchos.users.id"), nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
