import logging
import re

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

from core.config import get_settings

logger = logging.getLogger("researchos.security")


class ProblemDetailException(Exception):
    """RFC 9457 Problem Details exception."""

    def __init__(self, status: int, title: str, detail: str, type_uri: str = "about:blank"):
        self.status = status
        self.title = title
        self.detail = detail
        self.type_uri = type_uri


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(ProblemDetailException)
    async def problem_handler(request: Request, exc: ProblemDetailException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status,
            media_type="application/problem+json",
            content={
                "type": exc.type_uri,
                "title": exc.title,
                "status": exc.status,
                "detail": exc.detail,
                "instance": str(request.url.path),
            },
        )

    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            media_type="application/problem+json",
            content={
                "type": "about:blank",
                "title": "HTTP Error",
                "status": exc.status_code,
                "detail": str(exc.detail),
                "instance": str(request.url.path),
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        root = exc.__cause__ or exc
        safe_msg = re.sub(r"://[^@\s]+@", "://***@", str(root))[:240]
        logger.error(
            "Unhandled server exception on %s %s (%s: %s)",
            request.method,
            request.url.path,
            type(root).__name__,
            safe_msg,
        )
        # The outer ServerErrorMiddleware can bypass the inner CORS middleware.
        # Keep the existing exact origin allowlist for error responses as well.
        origin = request.headers.get("origin")
        headers = {"Cache-Control": "no-store", "Vary": "Origin"}
        if origin and origin in get_settings().cors_origin_list:
            headers["Access-Control-Allow-Origin"] = origin
            headers["Access-Control-Allow-Credentials"] = "true"
        return JSONResponse(
            headers=headers,
            status_code=500,
            media_type="application/problem+json",
            content={
                "type": "about:blank",
                "title": "Internal Server Error",
                "status": 500,
                "detail": "An unexpected internal error occurred.",
                "instance": str(request.url.path),
            },
        )
