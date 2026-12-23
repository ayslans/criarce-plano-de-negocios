"""Busca de trechos na base de conhecimento, trazida do projeto `vtx-rag-agents-airflow`."""

import json
from dataclasses import dataclass
from typing import Any, Protocol

from openai import AsyncOpenAI

from criarce.banco import Pool, conexao

# A ingestão grava os vetores com este modelo e este tamanho: mudar um deles exige refazer a base.
_MODELO_DE_EMBEDDING = "text-embedding-3-small"
_DIMENSOES = 1536


@dataclass(frozen=True)
class Trecho:
    content: str
    metadata: dict[str, Any]


class EmbeddingPort(Protocol):
    async def embed_query(self, text: str) -> list[float]: ...


class VectorSearchPort(Protocol):
    async def hybrid_search(
        self, tenant_id: str, query_text: str, query_embedding: list[float], match_count: int = 5
    ) -> list[Trecho]: ...


class EmbedderOpenAI:
    def __init__(self, cliente: AsyncOpenAI) -> None:
        self._cliente = cliente

    async def embed_query(self, text: str) -> list[float]:
        resposta = await self._cliente.embeddings.create(model=_MODELO_DE_EMBEDDING, input=text, dimensions=_DIMENSOES)
        return resposta.data[0].embedding


class BuscaPostgres:
    def __init__(self, pool: Pool) -> None:
        self._pool = pool

    async def hybrid_search(
        self, tenant_id: str, query_text: str, query_embedding: list[float], match_count: int = 5
    ) -> list[Trecho]:
        vetor = "[" + ",".join(f"{v:.8f}" for v in query_embedding) + "]"
        async with conexao(self._pool) as con, con.transaction():
            # A RLS da base só mostra os documentos deste tenant.
            await con.execute("select set_config('app.current_tenant', $1, true)", tenant_id)
            linhas = await con.fetch(
                "select content, metadata from hybrid_search_chunks($1, $2::vector, $3)", query_text, vetor, match_count
            )
        return [Trecho(linha["content"], _metadados(linha["metadata"])) for linha in linhas]


def _metadados(valor: Any) -> dict[str, Any]:
    return json.loads(valor) if isinstance(valor, str) else dict(valor)
