import ast
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Self

import pymupdf
import pytest
from rag_pipeline.chunking import chunk_document, compute_sha256
from rag_pipeline.embeddings import BatchEmbedder
from rag_pipeline.repository import VectorRepository

DAG = Path(__file__).resolve().parents[1] / "dags" / "rag_document_ingestion_dag.py"


class _FakeCursor:
    def __init__(self, rowcount: int = 0) -> None:
        self.calls: list[tuple[str, tuple[Any, ...]]] = []
        self.rowcount = rowcount

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def execute(self, sql: str, params: tuple[Any, ...] = ()) -> None:
        self.calls.append((sql, params))


class _FakeConnection:
    def __init__(self, cursor: _FakeCursor) -> None:
        self._cursor = cursor

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def cursor(self) -> _FakeCursor:
        return self._cursor

    def close(self) -> None:
        return None


def _repo(cursor: _FakeCursor) -> VectorRepository:
    return VectorRepository("postgresql://x", connect_fn=lambda _: _FakeConnection(cursor))


def test_remove_missing_define_tenant_e_preserva_os_presentes() -> None:
    cursor = _FakeCursor(rowcount=2)

    assert _repo(cursor).remove_missing("criarce", ["s3://raw-documents/criarce/a.pdf"]) == 2

    (_, tenant), (sql, args) = cursor.calls
    assert tenant == ("criarce",)
    assert "DELETE FROM documents" in sql and "tenant_id = %s" in sql and "source_uri <> ALL(%s)" in sql
    assert args == ("criarce", ["s3://raw-documents/criarce/a.pdf"])


def test_remove_missing_com_bucket_vazio_nao_apaga() -> None:
    cursor = _FakeCursor()

    assert _repo(cursor).remove_missing("criarce", []) == 0
    assert cursor.calls == []


def test_remove_outdated_apaga_so_o_conteudo_antigo_do_mesmo_arquivo() -> None:
    cursor = _FakeCursor()

    _repo(cursor).remove_outdated("criarce", "s3://raw-documents/criarce/a.pdf", "h" * 64)

    (_, tenant), (sql, args) = cursor.calls
    assert tenant == ("criarce",)
    assert "DELETE FROM documents" in sql and "content_hash <> %s" in sql
    assert args == ("criarce", "s3://raw-documents/criarce/a.pdf", "h" * 64)


def test_evento_de_ingestao_define_tenant_e_aceita_repeticao() -> None:
    cursor = _FakeCursor()

    _repo(cursor).record_ingestion_event("run-1", "criarce", "s3://f.pdf", "h" * 64, "indexed", "doc-1", 3)

    (_, tenant), (sql, args) = cursor.calls
    assert tenant == ("criarce",)
    assert "INSERT INTO ingestion_events" in sql and "ON CONFLICT (run_id, tenant_id, source_uri)" in sql
    assert args == ("run-1", "criarce", "s3://f.pdf", "h" * 64, "doc-1", "indexed", 3)


def test_hash_depende_so_do_conteudo() -> None:
    assert compute_sha256(b"a") == compute_sha256(b"a") != compute_sha256(b"b")
    assert len(compute_sha256(b"a")) == 64


def test_trechos_tem_sobreposicao_e_metadados() -> None:
    texto = ("A" * 60 + " " + "B" * 60 + " " + "C" * 60).encode()
    chunks = chunk_document(texto, "guia.md", chunk_size=80, overlap=20)

    assert [c.index for c in chunks] == [0, 1, 2]
    assert [c.metadata["char_start"] for c in chunks] == [0, 60, 120]
    assert all(c.metadata["filename"] == "guia.md" and c.metadata["page"] == 1 for c in chunks)


def test_trechos_de_pdf_guardam_a_pagina() -> None:
    doc = pymupdf.open()
    for texto in ("Primeira parte", "Segunda parte"):
        doc.new_page().insert_text((50, 72), texto)

    chunks = chunk_document(doc.tobytes(), "Manual.PDF")

    assert [(c.metadata["page"], c.content) for c in chunks] == [(1, "Primeira parte"), (2, "Segunda parte")]


@pytest.mark.parametrize("codificacao", ["utf-8", "utf-8-sig", "cp1252", "utf-16"])
def test_texto_mantem_os_acentos(codificacao: str) -> None:
    (chunk,) = chunk_document("Promoção e preço".encode(codificacao), "guia.txt")

    assert chunk.content == "Promoção e preço"


# O PostgreSQL recusa o caractere nulo, que alguns PDFs trazem.
def test_texto_perde_o_caractere_nulo() -> None:
    (chunk,) = chunk_document(b"guia\x00 de vendas", "guia.txt")

    assert chunk.content == "guia de vendas"


def test_arquivo_sem_texto_nao_gera_trechos() -> None:
    assert chunk_document(b" \n ", "vazio.md") == []


class _FakeEmbeddings:
    def __init__(self) -> None:
        self.lotes: list[list[str]] = []
        self.embeddings = self

    def create(self, model: str, input: list[str], dimensions: int) -> SimpleNamespace:
        self.lotes.append(input)
        # Fora de ordem, para provar que o resultado é reordenado por index.
        dados = [SimpleNamespace(index=i, embedding=[float(len(t))]) for i, t in enumerate(input)]
        return SimpleNamespace(data=dados[::-1])


def test_embeddings_em_lotes_e_em_ordem() -> None:
    cliente = _FakeEmbeddings()
    embedder = BatchEmbedder(api_key="", batch_size=2, client=cliente)

    assert embedder.embed_texts(["a", "bb", "ccc"]) == [[1.0], [2.0], [3.0]]
    assert cliente.lotes == [["a", "bb"], ["ccc"]]


def test_embeddings_exigem_a_chave() -> None:
    with pytest.raises(ValueError, match="OPENAI_API_KEY"):
        BatchEmbedder(api_key="")


def _tarefa(nome: str) -> ast.FunctionDef:
    arvore = ast.parse(DAG.read_text(encoding="utf-8"))
    return next(n for n in ast.walk(arvore) if isinstance(n, ast.FunctionDef) and n.name == nome)


# Antes da ingestão: o arquivo renomeado perde a linha antiga, deixa de ser duplicado e entra com o nome novo.
def test_a_descoberta_remove_o_que_saiu_do_bucket() -> None:
    chamadas = {
        n.func.attr
        for n in ast.walk(_tarefa("discover_documents"))
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
    }

    assert "remove_missing" in chamadas


# Um documento com falha não impede o resumo dos demais.
def test_o_resumo_tolera_falha_parcial() -> None:
    regras = [
        kw.value.value
        for d in _tarefa("summarize_run").decorator_list
        for kw in getattr(d, "keywords", [])
        if kw.arg == "trigger_rule"
    ]

    assert regras == ["all_done_min_one_success"]
