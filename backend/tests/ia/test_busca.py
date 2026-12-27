import json
from typing import Any

import httpx2
import pytest
from openai import AsyncOpenAI

from criarce.ia.busca import BuscaPostgres, EmbedderOpenAI


class _Tx:
    async def __aenter__(self) -> None:
        return None

    async def __aexit__(self, *args: object) -> None:
        return None


class _Con:
    def __init__(self, linhas: list[dict[str, Any]]) -> None:
        self._linhas = linhas
        self.chamadas: list[tuple[str, tuple[Any, ...]]] = []

    def transaction(self) -> _Tx:
        return _Tx()

    async def execute(self, sql: str, *args: Any) -> str:
        self.chamadas.append((sql, args))
        return "SELECT 1"

    async def fetch(self, sql: str, *args: Any) -> list[dict[str, Any]]:
        self.chamadas.append((sql, args))
        return self._linhas


class _Pool:
    def __init__(self, con: _Con) -> None:
        self._con = con

    def acquire(self) -> "_Pool":
        return self

    async def __aenter__(self) -> _Con:
        return self._con

    async def __aexit__(self, *args: object) -> None:
        return None


# O asyncpg devolve jsonb como texto, a não ser que a conexão tenha um conversor.
@pytest.mark.parametrize("converter", [json.dumps, dict], ids=["jsonb em texto", "jsonb convertido"])
async def test_busca_define_o_tenant_antes_da_consulta(converter: Any) -> None:
    metadados = converter({"filename": "guia.pdf", "page": 2, "char_start": 0})
    con = _Con([{"content": "Plano de marketing.", "metadata": metadados}])

    trechos = await BuscaPostgres(_Pool(con)).hybrid_search("criarce", "marketing", [0.5, -0.5], 3)  # type: ignore[arg-type]

    (sql_tenant, tenant), (sql_busca, args) = con.chamadas
    assert "set_config('app.current_tenant', $1, true)" in sql_tenant
    assert tenant == ("criarce",)
    assert "hybrid_search_chunks" in sql_busca
    assert args == ("marketing", "[0.50000000,-0.50000000]", 3)
    assert [(t.content, t.metadata["filename"], t.metadata["page"]) for t in trechos] == [
        ("Plano de marketing.", "guia.pdf", 2)
    ]


async def test_embedder_pede_o_modelo_da_base() -> None:
    corpos: list[dict[str, Any]] = []

    def responder(pedido: httpx2.Request) -> httpx2.Response:
        corpos.append(json.loads(pedido.content))
        item = {"object": "embedding", "index": 0, "embedding": [0.25, 0.75]}
        return httpx2.Response(200, json={"object": "list", "model": "m", "data": [item], "usage": {}})

    http = httpx2.AsyncClient(transport=httpx2.MockTransport(responder))
    vetor = await EmbedderOpenAI(AsyncOpenAI(api_key="x", http_client=http)).embed_query("texto")

    assert vetor == [0.25, 0.75]
    assert (corpos[0]["model"], corpos[0]["dimensions"], corpos[0]["input"]) == (
        "text-embedding-3-small",
        1536,
        "texto",
    )
