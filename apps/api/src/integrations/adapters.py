from typing import Any

from core.errors import ProblemDetailException


class UnconfiguredIntegrationAdapter:
    """Safe Phase 07 placeholder adapter that prevents accidental paid/external calls."""

    def __init__(self, provider_name: str):
        self.provider_name = provider_name

    def _not_enabled(self) -> None:
        raise ProblemDetailException(
            501,
            "Integration Not Configured",
            f"{self.provider_name} integration is scheduled for Phase 08 activation.",
        )

    def create_signed_upload_url(self, path: str, expires_in_seconds: int = 300) -> str:
        self._not_enabled()
        return ""

    def create_signed_download_url(self, path: str, expires_in_seconds: int = 300) -> str:
        self._not_enabled()
        return ""

    async def fetch_by_doi(self, doi: str) -> dict[str, Any]:
        self._not_enabled()
        return {}

    async def get_file_metadata(self, file_id: str, access_token: str) -> dict[str, Any]:
        self._not_enabled()
        return {}

    async def get_file_content(self, owner: str, repo: str, path: str, ref: str | None = None) -> dict[str, Any]:
        self._not_enabled()
        return {}

    async def send_email(self, to: str, subject: str, html_body: str) -> None:
        self._not_enabled()
