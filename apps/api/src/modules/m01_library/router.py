import csv
import io
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.errors import ProblemDetailException
from core.security import AuthenticatedUser, get_current_user, get_db_session, require_project_role
from modules.m01_library.models import LibraryEntry, LiteratureMatrixRow, Paper

router = APIRouter(tags=["M01 Research Library"])


class DoiLookupIn(BaseModel):
    doi: str = Field(min_length=4, max_length=200)


class PaperCreateIn(BaseModel):
    doi: str | None = None
    title: str = Field(min_length=2, max_length=500)
    authors: list[str] = Field(default_factory=list)
    venue: str | None = None
    published_year: int | None = None
    abstract: str | None = None
    source_url: str | None = None
    tags: list[str] = Field(default_factory=list)


class MatrixUpdateIn(BaseModel):
    reading_status: Literal["unread", "reading", "synthesized"] | None = None
    research_gap: str | None = None
    methodology: str | None = None
    dataset_used: str | None = None
    key_findings: str | None = None
    private_notes: str | None = None


class LibraryEntryOut(BaseModel):
    id: UUID
    project_id: UUID
    paper_id: UUID
    doi: str | None = None
    title: str
    authors: list
    venue: str | None = None
    published_year: int | None = None
    reading_status: str
    tags: list[str]
    is_pinned: bool
    research_gap: str | None = None
    methodology: str | None = None
    dataset_used: str | None = None
    key_findings: str | None = None


@router.post("/projects/{project_id}/library/lookup-doi")
async def lookup_doi_metadata(
    project_id: UUID,
    body: DoiLookupIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> dict:
    require_project_role(db, project_id, user.user_id)
    doi = body.doi.strip().removeprefix("https://doi.org/").removeprefix("http://doi.org/")
    url = f"https://api.crossref.org/works/{doi}"
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, headers={"User-Agent": "ResearchOS/0.1 (mailto:researchos@local)"})
            if resp.status_code != 200:
                raise ProblemDetailException(404, "DOI Not Found", f"Crossref returned {resp.status_code} for DOI {doi}.")
            msg = resp.json().get("message", {})
            title = (msg.get("title") or ["Untitled"])[0]
            authors = [
                f"{a.get('given', '')} {a.get('family', '')}".strip()
                for a in msg.get("author", [])[:10]
            ]
            venue = (msg.get("container-title") or [None])[0]
            year = None
            issued = msg.get("issued", {}).get("date-parts", [])
            if issued and issued[0]:
                year = issued[0][0]
            return {
                "doi": doi,
                "title": title,
                "authors": authors,
                "venue": venue,
                "published_year": year,
                "source_url": msg.get("URL") or f"https://doi.org/{doi}",
            }
    except ProblemDetailException:
        raise
    except Exception as exc:
        raise ProblemDetailException(502, "Upstream Error", f"Failed to query Crossref: {exc}") from exc


@router.get("/projects/{project_id}/library", response_model=list[LibraryEntryOut])
def list_project_library(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[LibraryEntryOut]:
    require_project_role(db, project_id, user.user_id)
    stmt = (
        select(LibraryEntry, Paper, LiteratureMatrixRow)
        .join(Paper, Paper.id == LibraryEntry.paper_id)
        .outerjoin(LiteratureMatrixRow, LiteratureMatrixRow.library_entry_id == LibraryEntry.id)
        .where(LibraryEntry.project_id == project_id)
        .order_by(LibraryEntry.is_pinned.desc(), LibraryEntry.created_at.desc())
    )
    rows = db.execute(stmt).all()
    return [
        LibraryEntryOut(
            id=entry.id,
            project_id=entry.project_id,
            paper_id=paper.id,
            doi=paper.doi,
            title=paper.title,
            authors=paper.authors,
            venue=paper.venue,
            published_year=paper.published_year,
            reading_status=entry.reading_status,
            tags=entry.tags,
            is_pinned=entry.is_pinned,
            research_gap=matrix.research_gap if matrix else None,
            methodology=matrix.methodology if matrix else None,
            dataset_used=matrix.dataset_used if matrix else None,
            key_findings=matrix.key_findings if matrix else None,
        )
        for entry, paper, matrix in rows
    ]


@router.post("/projects/{project_id}/library", response_model=LibraryEntryOut, status_code=201)
def add_paper_to_library(
    project_id: UUID,
    body: PaperCreateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    clean_doi = body.doi.strip() if body.doi else None
    paper = db.execute(select(Paper).where(Paper.doi == clean_doi)).scalar_one_or_none() if clean_doi else None
    if paper is None:
        paper = Paper(
            doi=clean_doi,
            title=body.title,
            authors=body.authors,
            venue=body.venue,
            published_year=body.published_year,
            abstract=body.abstract,
            source_url=body.source_url,
        )
        db.add(paper)
        db.flush()

    existing = db.execute(
        select(LibraryEntry).where(LibraryEntry.project_id == project_id, LibraryEntry.paper_id == paper.id)
    ).scalar_one_or_none()
    if existing is not None:
        raise ProblemDetailException(409, "Already in Library", "This paper is already in the project library.")

    entry = LibraryEntry(
        project_id=project_id,
        paper_id=paper.id,
        added_by=user.user_id,
        tags=body.tags,
    )
    db.add(entry)
    db.flush()
    matrix = LiteratureMatrixRow(library_entry_id=entry.id, project_id=project_id, updated_by=user.user_id)
    db.add(matrix)
    db.commit()
    db.refresh(entry)
    return LibraryEntryOut(
        id=entry.id,
        project_id=entry.project_id,
        paper_id=paper.id,
        doi=paper.doi,
        title=paper.title,
        authors=paper.authors,
        venue=paper.venue,
        published_year=paper.published_year,
        reading_status=entry.reading_status,
        tags=entry.tags,
        is_pinned=entry.is_pinned,
    )


@router.patch("/projects/{project_id}/library/{entry_id}/matrix", response_model=LibraryEntryOut)
def update_library_matrix(
    project_id: UUID,
    entry_id: UUID,
    body: MatrixUpdateIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> LibraryEntryOut:
    require_project_role(db, project_id, user.user_id, allowed_roles=("lead", "member"))
    entry = db.get(LibraryEntry, entry_id)
    if entry is None or entry.project_id != project_id:
        raise ProblemDetailException(404, "Not Found", "Library entry not found.")

    if body.reading_status is not None:
        entry.reading_status = body.reading_status
    if body.private_notes is not None:
        entry.private_notes = body.private_notes

    matrix = db.execute(select(LiteratureMatrixRow).where(LiteratureMatrixRow.library_entry_id == entry.id)).scalar_one_or_none()
    if matrix is None:
        matrix = LiteratureMatrixRow(library_entry_id=entry.id, project_id=project_id, updated_by=user.user_id)
        db.add(matrix)

    if body.research_gap is not None:
        matrix.research_gap = body.research_gap
    if body.methodology is not None:
        matrix.methodology = body.methodology
    if body.dataset_used is not None:
        matrix.dataset_used = body.dataset_used
    if body.key_findings is not None:
        matrix.key_findings = body.key_findings
    matrix.updated_by = user.user_id

    db.commit()
    paper = db.get(Paper, entry.paper_id)
    return LibraryEntryOut(
        id=entry.id,
        project_id=entry.project_id,
        paper_id=entry.paper_id,
        doi=paper.doi if paper else None,
        title=paper.title if paper else "",
        authors=paper.authors if paper else [],
        venue=paper.venue if paper else None,
        published_year=paper.published_year if paper else None,
        reading_status=entry.reading_status,
        tags=entry.tags,
        is_pinned=entry.is_pinned,
        research_gap=matrix.research_gap,
        methodology=matrix.methodology,
        dataset_used=matrix.dataset_used,
        key_findings=matrix.key_findings,
    )


@router.get("/projects/{project_id}/library/export.csv")
def export_library_matrix_csv(
    project_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> Response:
    entries = list_project_library(project_id, user, db)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["DOI", "Title", "Year", "Venue", "Status", "Methodology", "Dataset", "Research Gap", "Key Findings"])
    for e in entries:
        writer.writerow([e.doi or "", e.title, e.published_year or "", e.venue or "", e.reading_status, e.methodology or "", e.dataset_used or "", e.research_gap or "", e.key_findings or ""])
    content = "\ufeff" + buf.getvalue()
    return Response(content=content, media_type="text/csv; charset=utf-8", headers={"Content-Disposition": "attachment; filename=literature_matrix.csv"})
