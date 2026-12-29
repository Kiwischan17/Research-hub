from collections import defaultdict, deque
import threading
import time

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from core.config import get_settings

SENSITIVE_PATH_FRAGMENTS: tuple[str, ...] = (
    "/auth/sync",
    "/storage/oauth/",
    "/lookup-doi",
    "/upload-url",
    "/members",
    "/edit-requests",
)


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter for abuse & cost protection."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def allow(self, bucket_key: str, limit: int, window_seconds: float = 60.0) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._hits[bucket_key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(window_seconds - (now - q[0])) + 1)
                return False, retry_after
            q.append(now)
            # Periodic cleanup if too many distinct keys accumulate
            if len(self._hits) > 10000:
                stale = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
                for k in stale:
                    self._hits.pop(k, None)
            return True, 0


rate_limiter = SlidingWindowRateLimiter()


class SecurityHardeningMiddleware(BaseHTTPMiddleware):
    """Enforces payload size limits, sliding-window rate limits, and defensive HTTP headers."""

    async def dispatch(self, request: Request, call_next) -> Response:
        settings = get_settings()
        path = request.url.path

        # 1. Payload size cap (protects against memory exhaustion DoS on JSON endpoints)
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > settings.max_request_body_bytes:
                    return JSONResponse(
                        status_code=413,
                        media_type="application/problem+json",
                        content={
                            "type": "about:blank",
                            "title": "Payload Too Large",
                            "status": 413,
                            "detail": f"Request body exceeds limit of {settings.max_request_body_bytes} bytes.",
                            "instance": path,
                        },
                    )
            except ValueError:
                return JSONResponse(
                    status_code=400,
                    media_type="application/problem+json",
                    content={
                        "type": "about:blank",
                        "title": "Bad Request",
                        "status": 400,
                        "detail": "Malformed Content-Length header.",
                        "instance": path,
                    },
                )

        # 2. Rate limiting (general + stricter bucket for sensitive/external-API endpoints)
        if settings.rate_limit_enabled and request.method != "OPTIONS" and not path.endswith("/health"):
            client_ip = request.client.host if request.client else "unknown"
            auth_hdr = request.headers.get("authorization", "")
            subject = auth_hdr[-24:] if auth_hdr.startswith("Bearer ") and len(auth_hdr) > 24 else client_ip
            is_sensitive = any(frag in path for frag in SENSITIVE_PATH_FRAGMENTS)
            limit = settings.rate_limit_sensitive_per_minute if is_sensitive else settings.rate_limit_requests_per_minute
            bucket = f"{'sens' if is_sensitive else 'gen'}:{subject}"
            allowed, retry_after = rate_limiter.allow(bucket, limit=limit, window_seconds=60.0)
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    media_type="application/problem+json",
                    headers={"Retry-After": str(retry_after)},
                    content={
                        "type": "about:blank",
                        "title": "Too Many Requests",
                        "status": 429,
                        "detail": "Rate limit exceeded. Please wait before retrying.",
                        "instance": path,
                    },
                )

        response = await call_next(request)

        # 3. Defensive HTTP Security Headers
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if path.startswith(settings.api_prefix):
            response.headers.setdefault("Cache-Control", "no-store")
        if settings.is_production:
            response.headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
        return response
