import ipaddress
import re
from urllib.parse import urlparse
from uuid import uuid4

from core.errors import ProblemDetailException

DOI_PATTERN = re.compile(r"^10\.\d{4,9}/[-._;()/:A-Za-z0-9]+$")
DRIVE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{3,128}$")

ALLOWED_UPLOAD_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".pdf",
        ".txt",
        ".md",
        ".csv",
        ".tsv",
        ".json",
        ".ipynb",
        ".py",
        ".r",
        ".sql",
        ".tex",
        ".bib",
        ".doc",
        ".docx",
        ".xls",
        ".xlsx",
        ".ppt",
        ".pptx",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".zip",
    }
)

BLOCKED_ACTIVE_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".html",
        ".htm",
        ".xhtml",
        ".svg",
        ".xml",
        ".js",
        ".mjs",
        ".cjs",
        ".exe",
        ".dll",
        ".bat",
        ".cmd",
        ".ps1",
        ".sh",
        ".vbs",
        ".msi",
        ".scr",
        ".jar",
        ".docm",
        ".xlsm",
        ".pptm",
    }
)

ALLOWED_UPLOAD_MIME_PREFIXES: tuple[str, ...] = (
    "application/pdf",
    "application/json",
    "application/zip",
    "application/x-ipynb+json",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "text/plain",
    "text/markdown",
    "text/csv",
    "text/tab-separated-values",
    "text/x-tex",
    "text/x-python",
    "image/png",
    "image/jpeg",
    "image/webp",
)


def validate_safe_http_url(
    url: str | None,
    *,
    field_name: str = "url",
    allow_relative_static: bool = False,
    block_private_hosts: bool = True,
) -> str | None:
    """Validate that a user-supplied URL uses http(s) and does not target dangerous schemes or internal IPs."""
    if url is None:
        return None
    cleaned = url.strip()
    if not cleaned:
        return None
    if len(cleaned) > 2048:
        raise ProblemDetailException(422, "Invalid URL", f"{field_name} exceeds maximum length of 2048 characters.")
    if any(ch in cleaned for ch in ("\x00", "\r", "\n", "\t")):
        raise ProblemDetailException(422, "Invalid URL", f"{field_name} contains control characters.")

    if allow_relative_static and cleaned.startswith("/avatars/") and ".." not in cleaned and "\\" not in cleaned:
        return cleaned

    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in ("https", "http"):
        raise ProblemDetailException(422, "Unsafe URL Scheme", f"{field_name} must use https:// or http://.")
    if not parsed.netloc or not parsed.hostname:
        raise ProblemDetailException(422, "Invalid URL", f"{field_name} must include a valid hostname.")
    if parsed.username or parsed.password:
        raise ProblemDetailException(422, "Invalid URL", f"{field_name} must not contain embedded credentials.")

    host = parsed.hostname.lower().rstrip(".")
    if block_private_hosts:
        if host in ("localhost", "localhost.localdomain", "metadata.google.internal", "metadata"):
            raise ProblemDetailException(422, "Restricted Host", f"{field_name} cannot target internal or loopback hosts.")
        try:
            ip = ipaddress.ip_address(host)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
                raise ProblemDetailException(422, "Restricted IP", f"{field_name} cannot target private or internal IP ranges.")
        except ValueError:
            # Domain hostname (not an IP literal)
            if host.endswith(".internal") or host.endswith(".local"):
                raise ProblemDetailException(422, "Restricted Host", f"{field_name} cannot target internal domains.")
    return cleaned


def validate_doi(raw_doi: str) -> str:
    """Strictly validate Crossref DOI identifier to prevent SSRF / path traversal / query injection."""
    doi = raw_doi.strip()
    for prefix in ("https://doi.org/", "http://doi.org/", "https://dx.doi.org/", "http://dx.doi.org/", "doi:"):
        if doi.lower().startswith(prefix):
            doi = doi[len(prefix) :].strip()
    if not DOI_PATTERN.fullmatch(doi) or ".." in doi or "//" in doi or "\\" in doi:
        raise ProblemDetailException(422, "Invalid DOI", "DOI format is invalid (expected 10.xxxx/...).")
    return doi


def sanitize_upload_filename(filename: str, mime_type: str | None = None) -> str:
    """Validate upload filename extension, block active/executable content, and return a collision-safe basename."""
    raw = filename.strip()
    if not raw or "\x00" in raw or "/" in raw or "\\" in raw or raw in (".", "..") or ".." in raw:
        raise ProblemDetailException(422, "Invalid Filename", "Filename contains invalid path characters.")

    safe_base = re.sub(r"[^A-Za-z0-9._ -]", "_", raw).strip(" .")
    if not safe_base or "." not in safe_base:
        raise ProblemDetailException(422, "Invalid Filename", "Filename must include an approved file extension.")

    lower_name = safe_base.lower()
    for blocked in BLOCKED_ACTIVE_EXTENSIONS:
        if lower_name.endswith(blocked):
            raise ProblemDetailException(
                422,
                "Blocked File Type",
                f"File extension '{blocked}' is blocked for security reasons.",
            )

    ext = "." + lower_name.rsplit(".", 1)[-1]
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise ProblemDetailException(
            422,
            "Unsupported File Type",
            f"File extension '{ext}' is not in the allowed research file types.",
        )

    if mime_type:
        mt = mime_type.strip().lower().split(";", 1)[0].strip()
        if mt in ("text/html", "image/svg+xml", "application/javascript", "text/javascript", "application/x-msdownload"):
            raise ProblemDetailException(422, "Blocked MIME Type", f"MIME type '{mt}' is not permitted.")
        if not any(mt.startswith(prefix) for prefix in ALLOWED_UPLOAD_MIME_PREFIXES) and mt != "application/octet-stream":
            raise ProblemDetailException(422, "Unsupported MIME Type", f"MIME type '{mt}' is not permitted.")

    truncated = safe_base[-120:] if len(safe_base) > 120 else safe_base
    return f"{uuid4().hex[:12]}_{truncated}"


def validate_storage_object_path(path: str) -> str:
    """Ensure storage object paths contain no traversal segments, backslashes, or control characters."""
    if not path or "\x00" in path or "\\" in path:
        raise ProblemDetailException(422, "Invalid Storage Path", "Storage path contains invalid characters.")
    clean = path.strip("/")
    segments = clean.split("/")
    if not clean or any(seg in ("", ".", "..") or seg.startswith(".") for seg in segments):
        raise ProblemDetailException(422, "Invalid Storage Path", "Storage path traversal is forbidden.")
    return "/".join(segments)


def validate_drive_identifier(value: str, label: str = "file_id") -> str:
    cleaned = value.strip()
    if not DRIVE_ID_PATTERN.fullmatch(cleaned):
        raise ProblemDetailException(422, "Invalid Identifier", f"Invalid Google Drive {label}.")
    return cleaned


def sanitize_csv_cell(value: object) -> str:
    """Neutralize CSV / spreadsheet formula injection (CWE-1236)."""
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text
