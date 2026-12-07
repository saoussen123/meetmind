"""Settings loaded from ai-service/.env (see .env.example).

Secrets are SecretStr: their value never appears in logs, reprs or errors.
"""

import hmac
from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    # Speechmatics real-time API key (server side only, never sent to the backend or the browser)
    speechmatics_api_key: SecretStr = SecretStr("")
    # Optional region endpoint, e.g. wss://eu.rt.speechmatics.com/v2 (SDK default when empty)
    speechmatics_rt_url: Optional[str] = None
    # Shared with the backend: required on every /ws/transcribe connection
    ai_service_secret: SecretStr = SecretStr("")
    # The Speechmatics free tier allows 2 concurrent real-time sessions
    max_concurrent_sessions: int = 2

    @property
    def speechmatics_configured(self) -> bool:
        return bool(self.speechmatics_api_key.get_secret_value())

    @property
    def secret_configured(self) -> bool:
        return bool(self.ai_service_secret.get_secret_value())

    def is_valid_secret(self, candidate: Optional[str]) -> bool:
        expected = self.ai_service_secret.get_secret_value()
        # Constant-time comparison; an unset secret rejects everything
        return bool(expected) and bool(candidate) and hmac.compare_digest(candidate.encode(), expected.encode())


@lru_cache
def get_settings() -> Settings:
    return Settings()
