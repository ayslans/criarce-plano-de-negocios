"""Rotas `/api/equipe`: ler e criar a equipe."""

import logging
from typing import Any
from uuid import UUID

import httpx
import pytest
from conftest import Cliente, Con, Entrar, Subir, entrar_na_equipe, tabela

from criarce.banco import Pool
from criarce.equipes import passagem
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import Chaves

FORA_DO_AR = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
PERFIL = {
    "nome": "Caio Torres",
    "startup": "Maré Clara \ud800",
    "papel": "Coordenação",
    "cidade": "Fortaleza",
    "telefone": "",
    "maiorDeIdade": True,
}

type Pessoa = tuple[Cliente, Acesso]


@pytest.fixture
async def ana(entrar: Entrar) -> Pessoa:
    cliente, acesso, _ = await entrar("ana@exemplo.com")
    r = await cliente.gravar("PUT", "/api/jornada", {"perfil": PERFIL, "trilha": "tracao"}, None)
    assert r.status_code == 200
    return cliente, acesso


@pytest.fixture
async def bia(entrar: Entrar) -> Pessoa:
    return (await entrar("bia@exemplo.com"))[:2]


def resposta(r: httpx.Response) -> tuple[int, Any]:
    assert r.headers["cache-control"] == "no-store"
    assert r.headers["content-type"] == "application/json"
    return r.status_code, r.json()


async def ler(cliente: Cliente) -> tuple[int, Any]:
    return resposta(await cliente.http.get("/api/equipe", headers=cliente.headers))


async def criar(cliente: Cliente) -> tuple[int, Any]:
    return resposta(await cliente.gravar("POST", "/api/equipe", b"", None))


async def test_antes_de_criar_a_leitura_lista_os_documentos_que_iriam_e_depois_os_da_equipe(ana: Pessoa) -> None:
    cliente, _ = ana
    assert await ler(cliente) == (200, {"equipe": None, "documentos": []})
    plano = (await cliente.criar({"nome": "Sensor \ud800"})).json()
    documentos = [{"id": plano["id"], "nome": "Sensor \ud800"}]
    assert await ler(cliente) == (200, {"equipe": None, "documentos": documentos})

    codigo, equipe = await criar(cliente)
    assert codigo == 201
    (pessoa,) = equipe["pessoas"]
    assert equipe == {
        "id": str(UUID(equipe["id"])),
        "startup": "Maré Clara \ud800",
        "situacao": "em-formacao",
        "representante": True,
        "pessoas": [
            {
                "id": str(UUID(pessoa["id"])),
                "nome": "Caio Torres",
                "email": None,
                "funcao": "Coordenação",
                "papel": "representante",
                "voce": True,
            }
        ],
        "convites": [],
    }
    assert await ler(cliente) == (200, {"equipe": equipe, "documentos": documentos})
    assert await criar(cliente) == (200, equipe)
    # O mesmo plano, na mesma tela.
    assert (await cliente.abrir(plano["id"])).json() == plano


async def test_integrante_ve_as_pessoas_sem_convites_e_o_email_so_de_quem_nao_tem_nome(
    ana: Pessoa, bia: Pessoa, pool: Pool, chaves: Chaves
) -> None:
    _, equipe = await criar(ana[0])
    await entrar_na_equipe(pool, chaves, UUID(equipe["id"]), bia[1])
    codigo, da_bia = await criar(bia[0])
    assert (codigo, da_bia["situacao"], da_bia["representante"], da_bia["convites"]) == (200, "formada", False, None)
    campos = ("nome", "email", "funcao", "papel", "voce")
    assert [tuple(p[c] for c in campos) for p in da_bia["pessoas"]] == [
        ("Caio Torres", None, "Coordenação", "representante", False),
        (None, "bia@exemplo.com", None, "integrante", True),
    ]
    assert [p["voce"] for p in (await ler(ana[0]))[1]["equipe"]["pessoas"]] == [True, False]


async def test_sem_perfil_responde_409_com_o_motivo_e_nao_cria(bia: Pessoa, con: Con) -> None:
    assert await criar(bia[0]) == (
        409,
        {
            "erro": "Preencha as boas-vindas antes de criar a equipe: ela usa o nome da startup.",
            "motivo": "sem_perfil",
        },
    )
    assert await con.fetchval("select count(*) from equipes") == 0


async def test_quem_nao_tem_sessao_de_startup_nao_chega_a_equipe(ana: Pessoa, subir: Subir, con: Con) -> None:
    cliente, acesso = ana
    sem_sessao = Cliente(cliente.http)
    assert [(await ler(sem_sessao))[0], (await criar(sem_sessao))[0]] == [401, 401]
    de_fora = Cliente(cliente.http, origem="https://sub.exemplo.com")
    assert await criar(de_fora) == (403, {"erro": "Origem não permitida."})
    await con.execute("update users set tipo = 'mentor' where id = $1", acesso.usuario_id)
    outro_tipo = (403, {"erro": "Sua conta não tem acesso a esta área."})
    assert [await ler(cliente), await criar(cliente)] == [outro_tipo, outro_tipo]
    sem_login = Cliente(await subir(AUTH_DESATIVADA="1", DATABASE_URL=FORA_DO_AR))
    nao_ha = (404, {"erro": "Não encontrado."})
    assert [await ler(sem_login), await criar(sem_login)] == [nao_ha, nao_ha]
    assert await tabela(con, "users") and await con.fetchval("select count(*) from equipes") == 0


async def test_falha_na_copia_responde_500_e_o_log_nao_leva_conteudo(
    ana: Pessoa, con: Con, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    cliente, _ = ana
    await cliente.criar({"nome": "Documento sigiloso"})

    async def cair(*argumentos: Any) -> None:
        raise ValueError(f"não copiou {argumentos}")

    with monkeypatch.context() as m:
        m.setattr(passagem, "receber_copia", cair)
        codigo, corpo = await criar(cliente)
    assert (codigo, corpo) == (
        500,
        {"erro": "Não foi possível concluir a operação. Tente novamente em instantes."},
    )
    registros = [r.getMessage() for r in caplog.records if r.name == "criarce" and r.levelno >= logging.ERROR]
    assert registros == ["Erro inesperado {'name': 'ValueError'}"]
    assert not any(t in caplog.text for t in ("sigiloso", "Maré Clara", "Caio Torres", "ana@exemplo.com"))
    assert (await criar(cliente))[0] == 201
