"""Engine configuration, validated at boot.

Every variable the engine reads is declared here with a type and a default, so a typo in
``.env`` is a startup error rather than a silent fallback. Variable names match
``docs/infra/environments.md``.

Values that do not exist yet in the skeleton (Resource Hub) are declared as optional so the frame
boots without them; the sprint that wires each one tightens its validation.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

Environment = Literal["development", "test", "production"]
# ``auto``: Gemini when GEMINI_API_KEY is set, otherwise no model (tools answer 503). ``fake`` is
# the scripted provider for tests and offline development and is refused in production.
LlmProvider = Literal["auto", "gemini", "fake"]

# Values that look like a placeholder rather than a real secret. Refusing them in production stops
# a copied ``.env.example`` from quietly becoming the production configuration.
_PLACEHOLDER_SECRETS = frozenset(
    {"", "changeme", "change-me", "secret", "dev", "development", "test"}
)
_MIN_SECRET_LENGTH = 16

# The one configuration file every service reads: the repository-root ``.env`` (compose passes
# the same file into the container). Resolved from this file so the working directory does not
# matter when the engine runs bare.
_ENGINE_ROOT = Path(__file__).resolve().parents[2]
ENV_FILES: tuple[Path, ...] = (_ENGINE_ROOT.parent / ".env",)


class Settings(BaseSettings):
    """All engine configuration. Read once at startup via :func:`get_settings`."""

    model_config = SettingsConfigDict(
        env_file=ENV_FILES,
        env_file_encoding="utf-8",
        extra="ignore",
        frozen=True,
    )

    # --- Runtime -----------------------------------------------------------------------------
    engine_env: Environment = "development"
    log_level: str = "INFO"
    metrics_enabled: bool = True

    # --- Security ----------------------------------------------------------------------------
    engine_service_secret: SecretStr = Field(default=SecretStr(""))

    # --- Feature flags -----------------------------------------------------------------------
    # Comma-separated feature keys, or ``*`` for every discovered tool (development only).
    features_enabled: str = ""

    # --- Database (PostgreSQL 17 + pgvector, async) and Redis -----------------------------------
    database_url: str | None = None
    db_echo: bool = False
    db_pool_size: int = 5
    redis_url: str | None = None

    # --- LLM (Gemini via google-genai; ADR-0006) -----------------------------------------------
    llm_provider: LlmProvider = "auto"
    gemini_api_key: SecretStr | None = None
    gemini_model_generate: str = "gemini-2.5-flash"
    gemini_model_validate: str = "gemini-2.5-flash"
    gemini_model_embed: str = "gemini-embedding-001"
    #: Draws a picture for a subject no open library covers (#402). The last link in the
    #: chain — Commons and Openverse are tried first, because a real photograph of a two pence
    #: coin beats a generated impression of one.
    gemini_model_image: str = "gemini-2.5-flash-image"
    # Reasoning tokens per call for thinking models; ``None`` leaves the model's default, ``0``
    # switches thinking off (fastest / cheapest), ``-1`` lets the model decide dynamically.
    gemini_thinking_budget: int | None = None
    llm_timeout_seconds: float = Field(default=60.0, gt=0, le=600)
    llm_max_retries: int = Field(default=3, ge=0, le=10)
    # JSON object of model -> {"input": usd_per_1m, "output": usd_per_1m}; extends the defaults.
    llm_prices: str | None = None

    # --- Rendering (#53): PDFs and other generated files ----------------------------------------
    # Rendered PDFs are cached under MEDIA_DIR/render; /app/media (a volume) in the container.
    media_dir: Path = Path("media")

    # --- Jobs (#49): in-process worker pool for long generations ------------------------------
    jobs_concurrency: int = Field(default=4, ge=1, le=64)
    jobs_heartbeat_seconds: float = Field(default=15.0, gt=0, le=120)
    #: How long a job may go **silent** before it is treated as stuck (#250). This is the
    #: clock that matters: a generation reporting progress is alive however long it takes, so a
    #: forty-question sheet with a dozen figures and a slow model is never cut off for being big.
    #: Only silence is a failure.
    #: Comfortably above the pipeline's 15s heartbeat, so a tick that is merely late never
    #: reads as a stall.
    #: Where the ENGINE can fetch the server's uploads (#258). A worksheet keeps its picture
    #: URLs relative, because that is what a browser needs; WeasyPrint has no page to resolve
    #: them against, so it is given this base instead. Inside compose that is the service name.
    asset_base_url: str | None = None
    jobs_stall_seconds: float = Field(default=90.0, gt=0, le=1800)
    #: A backstop against a job that reports progress for ever. Deliberately generous — if this
    #: is the one that fires, something is wrong that the stall clock could not see.
    jobs_ceiling_seconds: float = Field(default=1800.0, gt=0, le=14400)

    # --- Resource Hub mirror (ADR-0002) ----------------------------------------------------------
    resourcehub_api_url: str | None = None
    resourcehub_api_key: SecretStr | None = None
    hub_timeout_seconds: float = Field(default=30.0, gt=0, le=300)
    hub_max_retries: int = Field(default=3, ge=0, le=10)
    # Parallel hub requests during a sync; the hub is shared with the marketing site, be polite.
    hub_concurrency: int = Field(default=4, ge=1, le=16)
    sync_enabled: bool = True
    sync_start_delay_minutes: int = Field(default=2, ge=0, le=1440)
    curriculum_sync_hours: int = Field(default=12, ge=1, le=168)
    #: How often to re-index the hub's resources and the text inside them (#399). Daily by
    #: default: the curriculum tree moves with a sync, the files behind it rarely do, and each
    #: one costs a download.
    resource_sync_hours: int = Field(default=24, ge=1, le=168)

    # --- Question pictures (#402) -------------------------------------------------------------
    #: Whether a question may carry a picture found in an open library. Off leaves drawn SVG
    #: figures untouched — those are a different mechanism and never depend on this.
    pictures_enabled: bool = True
    #: How long to wait on an image library before giving up and trying the next one. Short:
    #: a teacher is watching a progress bar, and a sheet prints perfectly well without a photo.
    picture_timeout_seconds: float = Field(default=8.0, gt=0, le=60)
    #: Pictures resolved at once across a sheet. The libraries are free and shared; this is
    #: politeness as much as throughput.
    picture_concurrency: int = Field(default=4, ge=1, le=16)
    #: Optional Openverse API token. Anonymous access works and is rate-limited; a token
    #: raises the limit.
    openverse_token: SecretStr | None = None
    #: Whether the chosen picture is shown to the model, with what the question asked for,
    #: before it is printed. Scoring compares words against a title; this looks at the picture.
    #: Off falls back to the title alone, which is how a toothbrush reaches a question on teeth.
    picture_check_enabled: bool = True
    #: Optional keys for the three libraries that want one. Each is simply left out of the
    #: chain when its key is unset, so the deployment works with none of them — they widen
    #: what can be found, they are not what makes finding work.
    pixabay_key: SecretStr | None = None
    pexels_key: SecretStr | None = None
    smithsonian_key: SecretStr | None = None

    @field_validator("database_url")
    @classmethod
    def _require_asyncpg_url(cls, value: str | None) -> str | None:
        if value is None or value.strip() == "":
            return None
        if not value.startswith("postgresql+asyncpg://"):
            msg = "DATABASE_URL must use the postgresql+asyncpg:// scheme"
            raise ValueError(msg)
        return value

    @field_validator("redis_url", "llm_prices")
    @classmethod
    def _blank_is_unset(cls, value: str | None) -> str | None:
        return None if value is None or value.strip() == "" else value

    @field_validator("gemini_api_key", "resourcehub_api_key")
    @classmethod
    def _blank_key_is_unset(cls, value: SecretStr | None) -> SecretStr | None:
        return None if value is None or value.get_secret_value().strip() == "" else value

    @field_validator("resourcehub_api_url")
    @classmethod
    def _hub_url(cls, value: str | None) -> str | None:
        if value is None or value.strip() == "":
            return None
        url = value.strip().rstrip("/")
        if not url.startswith(("http://", "https://")):
            msg = "RESOURCEHUB_API_URL must start with http:// or https://"
            raise ValueError(msg)
        return url

    @field_validator("llm_prices")
    @classmethod
    def _prices_must_be_json_object(cls, value: str | None) -> str | None:
        if value is None:
            return None
        from app.core.llm.cost import load_prices

        try:
            load_prices(value)
        except (ValueError, TypeError, AttributeError) as exc:
            msg = f"LLM_PRICES must be a JSON object of model -> {{input, output}}: {exc}"
            raise ValueError(msg) from exc
        return value

    @field_validator("gemini_thinking_budget", mode="before")
    @classmethod
    def _blank_int_is_unset(cls, value: object) -> object:
        return None if isinstance(value, str) and value.strip() == "" else value

    @field_validator("log_level")
    @classmethod
    def _normalise_log_level(cls, value: str) -> str:
        level = value.strip().upper() or "INFO"
        if level not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
            msg = f"LOG_LEVEL must be a standard logging level, got {value!r}"
            raise ValueError(msg)
        return level

    @model_validator(mode="after")
    def _gemini_needs_a_key(self) -> Settings:
        if self.llm_provider == "gemini" and self.gemini_api_key is None:
            msg = "GEMINI_API_KEY is required when LLM_PROVIDER=gemini"
            raise ValueError(msg)
        return self

    @model_validator(mode="after")
    def _refuse_weak_secret_in_production(self) -> Settings:
        """Production must never start with an empty or placeholder service secret.

        The secret is the only thing standing between the public internet and every tool endpoint,
        so this is a hard refusal rather than a warning nobody reads.
        """
        if self.engine_env != "production":
            return self

        if self.llm_provider == "fake":
            msg = "LLM_PROVIDER=fake is for tests and development only; refusing in production"
            raise ValueError(msg)

        secret = self.engine_service_secret.get_secret_value()
        if secret.strip().lower() in _PLACEHOLDER_SECRETS or len(secret) < _MIN_SECRET_LENGTH:
            msg = (
                "ENGINE_SERVICE_SECRET is missing or placeholder-like; refusing to start in "
                f"production (need at least {_MIN_SECRET_LENGTH} characters)"
            )
            raise ValueError(msg)
        return self

    @property
    def enabled_features(self) -> frozenset[str]:
        """Feature keys allowed to mount, parsed from ``FEATURES_ENABLED``."""
        return frozenset(key.strip() for key in self.features_enabled.split(",") if key.strip())

    @property
    def all_features_enabled(self) -> bool:
        """``FEATURES_ENABLED=*`` — every discovered tool mounts. Convenience for development."""
        return "*" in self.enabled_features

    @property
    def is_production(self) -> bool:
        return self.engine_env == "production"

    @property
    def hub_configured(self) -> bool:
        return self.resourcehub_api_url is not None and self.resourcehub_api_key is not None

    @property
    def resolved_llm_provider(self) -> Literal["gemini", "fake", "none"]:
        """Which provider :func:`app.core.llm.build_provider` will construct."""
        if self.llm_provider == "fake":
            return "fake"
        if self.llm_provider == "gemini" or self.gemini_api_key is not None:
            return "gemini"
        return "none"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """The process-wide settings instance.

    Cached so every dependency sees the same object; tests clear the cache to inject overrides.
    """
    return Settings()
