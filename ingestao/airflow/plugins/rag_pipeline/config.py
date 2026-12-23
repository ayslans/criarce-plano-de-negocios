import os
from dataclasses import dataclass, field

# Único tenant da base: pasta dos documentos no MinIO e filtro da RLS no PostgreSQL.
TENANT = "criarce"


@dataclass(frozen=True)
class PipelineConfig:
    rag_db_url: str = field(repr=False)
    minio_endpoint: str
    minio_access_key: str = field(repr=False)
    minio_secret_key: str = field(repr=False)
    minio_bucket: str
    openai_api_key: str = field(repr=False)

    @classmethod
    def from_env(cls) -> "PipelineConfig":
        return cls(
            rag_db_url=os.environ["RAG_DATABASE_URL"],
            minio_endpoint=os.environ["MINIO_ENDPOINT"],
            minio_access_key=os.environ["MINIO_ROOT_USER"],
            minio_secret_key=os.environ["MINIO_ROOT_PASSWORD"],
            minio_bucket=os.environ["MINIO_BUCKET_RAW"],
            openai_api_key=os.environ.get("OPENAI_API_KEY", ""),
        )
