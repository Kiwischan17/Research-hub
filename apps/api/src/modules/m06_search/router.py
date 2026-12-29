from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from core.security import AuthenticatedUser, get_current_user, get_db_session

router = APIRouter(tags=["M06 Global Search"])


class SearchHit(BaseModel):
    entity_type: str
    entity_id: UUID
    project_id: UUID | None = None
    title: str
    snippet: str
    score: float


@router.get("/search", response_model=list[SearchHit])
def global_search(
    q: str = Query(min_length=1, max_length=200),
    project_id: UUID | None = None,
    limit: int = Query(default=20, ge=1, le=50),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db_session),
) -> list[SearchHit]:
    """Vietnamese unaccent + FTS + trigram search strictly scoped to authorized projects and share_scope."""
    sql = text(
        """
        SELECT
            sd.entity_type,
            sd.entity_id,
            sd.project_id,
            sd.title,
            left(sd.body_text, 180) AS snippet,
            GREATEST(
                ts_rank(sd.search_vector, plainto_tsquery('simple', researchos.immutable_unaccent(:q))),
                extensions.similarity(researchos.immutable_unaccent(sd.title), researchos.immutable_unaccent(:q))
            ) AS score
        FROM researchos.search_documents sd
        INNER JOIN researchos.project_members pm
            ON pm.project_id = sd.project_id
            AND pm.user_id = :user_id
        LEFT JOIN researchos.resources res
            ON sd.entity_type = 'resource'
            AND res.id = sd.entity_id
        WHERE
            (:project_id IS NULL OR sd.project_id = :project_id)
            AND (res.id IS NULL OR res.archived_at IS NULL)
            AND (
                (pm.role = 'lead' AND sd.share_scope IN ('project', 'shared_with_supervisor', 'lead_only'))
                OR (pm.role = 'supervisor' AND sd.share_scope = 'shared_with_supervisor')
                OR (pm.role IN ('member', 'viewer') AND sd.share_scope IN ('project', 'shared_with_supervisor'))
                OR (
                    sd.entity_type = 'resource'
                    AND sd.share_scope IN ('private', 'restricted')
                    AND (
                        COALESCE(res.owner_user_id, res.created_by) = :user_id
                        OR EXISTS (
                            SELECT 1
                            FROM researchos.resource_permissions rp
                            WHERE rp.resource_id = sd.entity_id
                              AND rp.user_id = :user_id
                              AND rp.revoked_at IS NULL
                        )
                    )
                )
            )
            AND (
                sd.search_vector @@ plainto_tsquery('simple', researchos.immutable_unaccent(:q))
                OR researchos.immutable_unaccent(sd.title) ILIKE '%' || researchos.immutable_unaccent(:q) || '%'
            )
        ORDER BY score DESC, sd.updated_at DESC
        LIMIT :limit
        """
    )
    rows = db.execute(
        sql,
        {"q": q.strip(), "user_id": str(user.user_id), "project_id": str(project_id) if project_id else None, "limit": limit},
    ).mappings().all()
    return [
        SearchHit(
            entity_type=r["entity_type"],
            entity_id=r["entity_id"],
            project_id=r["project_id"],
            title=r["title"],
            snippet=r["snippet"] or "",
            score=float(r["score"] or 0.0),
        )
        for r in rows
    ]
