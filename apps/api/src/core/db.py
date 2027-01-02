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
    db_url = settings.database_url
    if is_serverless and ".pooler.supabase.com:5432/" in db_url:
        db_url = db_url.replace(".pooler.supabase.com:5432/", ".pooler.supabase.com:6543/", 1)
    connect_args: dict = {}
    if db_url.startswith("postgres"):
        connect_args["connect_timeout"] = 10
        if is_serverless:
            connect_args["prepare_threshold"] = None
    if is_serverless:
        return create_engine(
            db_url,
            poolclass=NullPool,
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
