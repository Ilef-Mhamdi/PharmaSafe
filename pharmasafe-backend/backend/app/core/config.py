from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Centralized application configuration.
    Values are read from environment variables / a local .env file.
    Never hard-code secrets here — this file only defines defaults and types.
    """

    database_url: str = "postgresql+psycopg2://pharmasafe:pharmasafe@localhost:5432/pharmasafe"
    environment: str = "development"
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
