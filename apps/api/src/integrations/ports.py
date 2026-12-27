from typing import Any, Protocol


class StoragePort(Protocol):
    """Private object storage port (Supabase Storage / S3-compatible)."""

    def create_signed_upload_url(self, path: str, expires_in_seconds: int = 300) -> str: ...
    def create_signed_download_url(self, path: str, expires_in_seconds: int = 300) -> str: ...


class ExternalMetadataPort(Protocol):
    """Scientific metadata lookup port (Crossref / OpenAlex)."""

    async def fetch_by_doi(self, doi: str) -> dict[str, Any]: ...


class DrivePort(Protocol):
    """Google Drive read/export port (drive.file scope)."""

    async def get_file_metadata(self, file_id: str, access_token: str) -> dict[str, Any]: ...


class GitHubPort(Protocol):
    """GitHub repository/file read port."""

    async def get_file_content(self, owner: str, repo: str, path: str, ref: str | None = None) -> dict[str, Any]: ...


class EmailPort(Protocol):
    """Transactional & digest email port."""

    async def send_email(self, to: str, subject: str, html_body: str) -> None: ...
