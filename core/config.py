from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url:str
    test_database_url:str
    jwt_secret_key:str
    jwt_algorithm:str = "HS256"
    access_token_expire_minutes:int = 30
    db_schema:str = "notes"

    # Origins allowed to call the API from a browser. Comma separated.
    # Only needed when the frontend is served from somewhere other than this app.
    cors_origins:str = "http://localhost:5500,http://127.0.0.1:5500,http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

settings = Settings() # type: ignore