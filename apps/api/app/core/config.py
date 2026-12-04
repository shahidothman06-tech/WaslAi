"""Application settings, loaded from environment variables (and `.env` in development)."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "test", "staging", "production"] = "development"
    app_name: str = "Wasl AI API"
    log_level: str = "INFO"
    log_json: bool = Field(default=True, description="JSON logs; set false for pretty dev logs")

    database_url: str = "postgresql+asyncpg://wasl:wasl@localhost:5432/wasl"

    # Public URL of the web app: used in email links and for the Origin check.
    app_base_url: str = "http://localhost:3000"
    extra_allowed_origins: list[str] = Field(default_factory=list)

    # Sessions
    session_cookie_name: str = "wasl_session"
    session_ttl_days: int = 30
    cookie_secure: bool | None = None  # defaults to True outside development/test

    # Login protection
    max_failed_logins: int = 5
    lockout_minutes: int = 15
    rate_limit_per_minute: int = 20  # per IP, for auth endpoints

    # Token lifetimes
    verify_email_ttl_hours: int = 48
    reset_password_ttl_minutes: int = 60

    # AI models. Keys live only in server environment variables, never in the browser.
    anthropic_api_key: SecretStr | None = None
    openai_api_key: SecretStr | None = None
    enable_test_model: bool = True  # free built-in model that needs no key
    default_model: str | None = None  # e.g. "anthropic:claude-haiku-5-5"
    test_model_delay_ms: int = 25  # makes the test model stream like a real one
    llm_timeout_seconds: float = 120.0
    llm_max_retries: int = 3
    playground_max_chars: int = 4000

    @field_validator("anthropic_api_key", "openai_api_key", "default_model", mode="before")
    @classmethod
    def blank_is_none(cls, value: object) -> object:
        return None if isinstance(value, str) and not value.strip() else value

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def secure_cookies(self) -> bool:
        if self.cookie_secure is not None:
            return self.cookie_secure
        return self.environment not in ("development", "test")

    @property
    def allowed_origins(self) -> set[str]:
        return {self.app_base_url.rstrip("/"), *(o.rstrip("/") for o in self.extra_allowed_origins)}


@lru_cache
def get_settings() -> Settings:
    return Settings()
