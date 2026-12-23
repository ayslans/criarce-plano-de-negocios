import json
from collections.abc import AsyncIterator, Awaitable, Callable
from datetime import datetime
from pathlib import Path
from uuid import UUID

import pytest
from conftest import Con

from criarce.banco import Pool, criar_pool
from criarce.config import Config
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.schema import SECOES, Plano, plano_padrao, serializar
from criarce.seguranca.chaves import Chaves

ANA = UUID("0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11")
BIA = UUID("1c9f6a52-6a0e-4c43-9a2c-0d9f1f0b7a22")
EMAIL = "ana@exemplo.com"
SESSAO = "5" * 64
ENTIDADES, LEDGER = "entities.entity_registry", "ledger.transactions"

type Legado = Callable[..., Awaitable[None]]


# Os comandos rodam com o superusuário.
@pytest.fixture
async def pool(banco: str, pasta_de_chaves: Path) -> AsyncIterator[Pool]:
    async with criar_pool(Config(banco, None, False, str(pasta_de_chaves))) as pool:
        yield pool


@pytest.fixture
def sem_login(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves)


@pytest.fixture
def de_ana(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves, Acesso(ANA, SESSAO))


@pytest.fixture
async def pessoas(con: Con) -> None:
    await con.executemany("insert into users (id, email) values ($1, $2)", [(ANA, EMAIL), (BIA, "bia@exemplo.com")])


def plano(plano_id: str, empresa: str, atualizado_em: str = "2026-05-02T10:00:00.123Z") -> Plano:
    return Plano.model_validate(
        {
            **serializar(plano_padrao(f"Plano {plano_id}")),
            "id": plano_id,
            "criadoEm": "2026-05-01T09:00:00.456Z",
            "atualizadoEm": atualizado_em,
            "capa": {"empresa": empresa},
            "avaliacoes": {"mercado": "Bom"},
        }
    )


@pytest.fixture
def inserir_legado(con: Con) -> Legado:
    async def inserir(dado: Plano, usuario_id: UUID | None = None) -> None:
        documento = serializar(dado)
        datas = [datetime.fromisoformat(d) for d in (dado.criadoEm, dado.atualizadoEm)]
        await con.execute(
            "insert into planos (id, nome, empresa, criado_em, atualizado_em, usuario_id)"
            " values ($1, $2, $3, $4, $5, $6)",
            dado.id,
            dado.nome,
            dado.capa.empresa,
            *datas,
            usuario_id,
        )
        await con.executemany(
            "insert into plano_secoes (plano_id, secao, dados) values ($1, $2, $3)",
            [(dado.id, secao, json.dumps(documento[secao])) for secao in SECOES if secao != "avaliacoes"],
        )
        await con.executemany(
            "insert into plano_avaliacoes (plano_id, bloco, nota) values ($1, $2, $3)",
            [(dado.id, bloco, nota) for bloco, nota in dado.avaliacoes.items()],
        )

    return inserir
