from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg2://pharmasafe:pharmasafe@localhost:5432/pharmasafe"
    environment: str = "development"
    cors_origins: str = "http://localhost:5173,http://localhost:5174,http://localhost:3000"

    # --- Auth ---
    secret_key: str = "dev-only-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 8  # one working day

    # --- LLM (any OpenAI-compatible chat API: DeepSeek, Groq, OpenRouter, OpenAI, local Ollama...) ---
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_api_key: str = ""
    llm_model: str = "openai/gpt-oss-120b"
    llm_vision_model: str = "qwen/qwen3.8-27b"  # image transcription (prescription photos)

    llm_timeout_seconds: float = 60.0

    llm_verify: bool = True  # second AI pass that checks each quoted snippet really is a prescription statement
    llm_json_mode: bool = True  # set LLM_JSON_MODE=false if your provider rejects response_format

    # --- Neo4j knowledge graph (separate Docker container; the password lives only in .env) ---
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = ""
    neo4j_database: str = "neo4j"

    # --- openFDA (optional key; works without it at a lower daily limit) ---
    openfda_api_key: str = ""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()