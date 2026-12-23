import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from airflow.sdk import dag, get_current_context, task
from rag_pipeline.chunking import chunk_document, compute_sha256
from rag_pipeline.config import TENANT, PipelineConfig
from rag_pipeline.embeddings import EMBEDDING_MODEL, BatchEmbedder
from rag_pipeline.repository import VectorRepository
from rag_pipeline.storage import MinIOStorage

logger = logging.getLogger(__name__)


def _storage(cfg: PipelineConfig) -> MinIOStorage:
    return MinIOStorage(cfg.minio_endpoint, cfg.minio_access_key, cfg.minio_secret_key, cfg.minio_bucket)


@dag(
    dag_id="rag_document_ingestion",
    description="Carrega os documentos de raw-documents/criarce/ na base de conhecimento da IA.",
    start_date=datetime(2026, 1, 1, tzinfo=UTC),
    schedule=None,
    catchup=False,
    max_active_runs=1,
    tags=["criarce", "ia"],
    default_args={
        "owner": "criarce",
        "retries": 3,
        "retry_delay": timedelta(seconds=15),
        "retry_exponential_backoff": True,
        "max_retry_delay": timedelta(minutes=5),
    },
)
def rag_document_ingestion():
    @task
    def discover_documents() -> list[dict[str, Any]]:
        cfg = PipelineConfig.from_env()
        docs = _storage(cfg).list_documents(TENANT)
        # Antes da ingestão: o arquivo renomeado deixa de ser duplicado e entra com o nome novo.
        removidos = VectorRepository(cfg.rag_db_url).remove_missing(TENANT, [doc["source_uri"] for doc in docs])
        logger.info("Documentos no bucket: %d. Removidos da base: %d", len(docs), removidos)
        return docs

    @task(max_active_tis_per_dag=4)
    def ingest_document(doc: dict[str, Any]) -> dict[str, Any]:
        cfg = PipelineConfig.from_env()
        repo = VectorRepository(cfg.rag_db_url)
        run_id = get_current_context()["run_id"]

        raw_bytes = _storage(cfg).download_bytes(doc["key"])
        content_hash = compute_sha256(raw_bytes)

        def concluir(status: str, document_id: str | None = None, chunk_count: int = 0) -> dict[str, Any]:
            repo.record_ingestion_event(
                run_id, doc["tenant_id"], doc["source_uri"], content_hash, status, document_id, chunk_count
            )
            logger.info("%s: %s, %d trecho(s)", doc["source_uri"], status, chunk_count)
            return {"key": doc["key"], "status": status, "chunks": chunk_count}

        if repo.hash_exists(doc["tenant_id"], content_hash):
            repo.remove_outdated(doc["tenant_id"], doc["source_uri"], content_hash)
            return concluir("skipped")

        chunks = chunk_document(raw_bytes, doc["filename"])
        if not chunks:
            repo.remove_outdated(doc["tenant_id"], doc["source_uri"], content_hash)
            return concluir("empty")

        embeddings = BatchEmbedder(cfg.openai_api_key).embed_texts([c.content for c in chunks])
        doc_id = repo.upsert_document(
            tenant_id=doc["tenant_id"],
            source_uri=doc["source_uri"],
            filename=doc["filename"],
            content_hash=content_hash,
            chunks=chunks,
            embeddings=embeddings,
            doc_metadata={"bucket": doc["bucket"], "key": doc["key"], "embedding_model": EMBEDDING_MODEL},
        )
        return concluir("indexed", doc_id, len(chunks))

    # Documentos com falha chegam ausentes; sem nenhum sucesso, a tarefa vira upstream_failed.
    @task(trigger_rule="all_done_min_one_success")
    def summarize_run(results: list[dict[str, Any]]) -> dict[str, int]:
        status = [r["status"] for r in results]
        summary = {s: status.count(s) for s in ("indexed", "skipped", "empty")}
        logger.info("Resumo da carga: %s", summary)
        return summary

    summarize_run(ingest_document.expand(doc=discover_documents()))


rag_document_ingestion()
