import json
from collections.abc import Callable
from contextlib import contextmanager

from rag_pipeline.chunking import TextChunk


def _to_pgvector_literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{v:.8f}" for v in vec) + "]"


def _default_connect(db_url: str):
    # Import tardio: os testes rodam sem psycopg2 instalado.
    import psycopg2

    return psycopg2.connect(db_url)


class VectorRepository:
    def __init__(self, db_url: str, connect_fn: Callable = _default_connect) -> None:
        self._db_url = db_url
        self._connect = connect_fn

    @contextmanager
    def _transaction(self, tenant_id: str):
        conn = self._connect(self._db_url)
        try:
            with conn, conn.cursor() as cur:
                cur.execute("SELECT set_config('app.current_tenant', %s, true)", (tenant_id,))
                yield cur
        finally:
            conn.close()

    def hash_exists(self, tenant_id: str, content_hash: str) -> bool:
        with self._transaction(tenant_id) as cur:
            cur.execute(
                "SELECT 1 FROM documents WHERE tenant_id = %s AND content_hash = %s LIMIT 1",
                (tenant_id, content_hash),
            )
            return cur.fetchone() is not None

    def remove_missing(self, tenant_id: str, source_uris: list[str]) -> int:
        """Remove os documentos que saíram do bucket. Lista vazia não apaga nada: pode ser um volume perdido."""
        if not source_uris:
            return 0
        with self._transaction(tenant_id) as cur:
            cur.execute(
                "DELETE FROM documents WHERE tenant_id = %s AND source_uri <> ALL(%s)",
                (tenant_id, source_uris),
            )
            return cur.rowcount

    def remove_outdated(self, tenant_id: str, source_uri: str, content_hash: str) -> None:
        """Remove o conteúdo antigo de um arquivo que ficou vazio ou igual a outro."""
        with self._transaction(tenant_id) as cur:
            cur.execute(
                "DELETE FROM documents WHERE tenant_id = %s AND source_uri = %s AND content_hash <> %s",
                (tenant_id, source_uri, content_hash),
            )

    def record_ingestion_event(
        self,
        run_id: str,
        tenant_id: str,
        source_uri: str,
        content_hash: str,
        status: str,
        document_id: str | None,
        chunk_count: int,
    ) -> None:
        with self._transaction(tenant_id) as cur:
            cur.execute(
                """
                INSERT INTO ingestion_events (
                    run_id, tenant_id, source_uri, content_hash, document_id, status, chunk_count
                ) VALUES (%s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (run_id, tenant_id, source_uri) DO UPDATE SET
                    content_hash = EXCLUDED.content_hash,
                    document_id = EXCLUDED.document_id,
                    status = EXCLUDED.status,
                    chunk_count = EXCLUDED.chunk_count
                """,
                (run_id, tenant_id, source_uri, content_hash, document_id, status, chunk_count),
            )

    def upsert_document(
        self,
        tenant_id: str,
        source_uri: str,
        filename: str,
        content_hash: str,
        chunks: list[TextChunk],
        embeddings: list[list[float]],
        doc_metadata: dict,
    ) -> str:
        from psycopg2.extras import execute_values

        with self._transaction(tenant_id) as cur:
            cur.execute(
                "DELETE FROM documents WHERE tenant_id = %s AND source_uri = %s",
                (tenant_id, source_uri),
            )
            cur.execute(
                """
                INSERT INTO documents (tenant_id, source_uri, filename, content_hash, status, metadata)
                VALUES (%s, %s, %s, %s, 'indexed', %s::jsonb)
                RETURNING id
                """,
                (tenant_id, source_uri, filename, content_hash, json.dumps(doc_metadata)),
            )
            doc_id = str(cur.fetchone()[0])

            rows = [
                (
                    doc_id,
                    tenant_id,
                    chunk.index,
                    chunk.content,
                    json.dumps(chunk.metadata),
                    _to_pgvector_literal(emb),
                )
                for chunk, emb in zip(chunks, embeddings, strict=True)
            ]

            execute_values(
                cur,
                """
                INSERT INTO document_chunks (
                    document_id, tenant_id, chunk_index, content, metadata, embedding
                ) VALUES %s
                """,
                rows,
                template="(%s, %s, %s, %s, %s::jsonb, %s::vector)",
                page_size=100,
            )
            return doc_id
