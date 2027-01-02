from collections.abc import Generator
import os
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from core.config import get_settings


class Base(DeclarativeBase):
    """SQLAlchemy declarative base for ResearchOS isolated schema."""
    pass


def _build_engine():
    settings = get_settings()
    if not settings.database_url:
        return None
    is_serverless = settings.is_production or bool(os.environ.get("VERCEL"))
    connect_args = {"connect_timeout": 10} if settings.database_url.startswith("postgres") else {}
    if is_serverless:
        return create_engine(
            settings.database_url,
            pool_pre_ping=True,
            pool_size=2,
            max_overflow=2,
            pool_recycle=300,
            connect_args=connect_args,
        )
    return create_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
        connect_args=connect_args,
    )


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False) if engine else None


def get_db() -> Generator[Session, None, None]:
    if SessionLocal is None:
        raise RuntimeError("DATABASE_URL is not configured.")
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_db_connection(db: Session) -> bool:
    db.execute(text("SELECT 1"))
    return True
