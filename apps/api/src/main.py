import os
import sys

_SRC_DIR = os.path.dirname(os.path.abspath(__file__))
if _SRC_DIR not in sys.path:
    sys.path.insert(0, _SRC_DIR)

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from core.config import get_settings
from core.db import check_db_connection
from core.errors import register_exception_handlers
from core.middleware import SecurityHardeningMiddleware
from core.security import AuthenticatedUser, get_current_user, get_db_session
from modules.m00_core.router import router as m00_router
from modules.m01_library.router import router as m01_router
from modules.m02_workspace.router import router as m02_router
from modules.m03_management.router import router as m03_router
from modules.m04_calendar.router import router as m04_router
from modules.m05_notifications.router import router as m05_router
from modules.m06_search.router import router as m06_router


def create_app() -> FastAPI:
    settings = get_settings()
    is_prod = settings.is_production
    app = FastAPI(
        title=settings.app_name,
        version="0.3.0",
        openapi_url=None if is_prod else f"{settings.api_prefix}/openapi.json",
        docs_url=None if is_prod else f"{settings.api_prefix}/docs",
        redoc_url=None,
    )

    app.add_middleware(SecurityHardeningMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Accept", "X-Idempotency-Key"],
    )
    register_exception_handlers(app)

    v1 = APIRouter(prefix=settings.api_prefix)

    @v1.get("/health", tags=["System"])
    def health() -> dict:
        return {"status": "ok", "service": "researchos-api", "version": "0.3.0"}

    @v1.get("/health/db", tags=["System"])
    def health_db(
        _user: AuthenticatedUser = Depends(get_current_user),
        db: Session = Depends(get_db_session),
    ) -> dict:
        check_db_connection(db)
        return {"status": "ok", "database": "connected"}

    v1.include_router(m00_router)
    v1.include_router(m01_router)
    v1.include_router(m02_router)
    v1.include_router(m03_router)
    v1.include_router(m04_router)
    v1.include_router(m05_router)
    v1.include_router(m06_router)

    app.include_router(v1)
    return app


app = create_app()
