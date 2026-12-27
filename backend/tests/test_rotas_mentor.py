"""Rotas `/api/mentor/startups`: o mentor vê só as startups vinculadas, e só se o plano foi iniciado."""

import logging
import uuid
from typing import Any

import httpx
import pytest
from conftest import Cliente, Con, Entrar, Subir, formar_equipe

from criarce.banco import Pool, conexao
from criarce.documentos import DA_STARTUP
from criarce.documentos.guarda import tem_ativo
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import sujeito_da_equipe

URL = "/api/mentor/startups"
ID = uuid.UUID(int=1)
SEM_VINCULO = {"erro": "Sua conta não tem acesso a esta startup."}
PLANO = "Boia secreta da enseada"

type Pessoa = tuple[Cliente, Acesso]


async def ler(cliente: Cliente, url: str = URL) -> httpx.Response:
    r = await cliente.http.get(url, headers=cliente.headers)
    assert r.headers["cache-control"] == "no-store"
    return r


async def listar(cliente: Cliente) -> Any:
    r = await ler(cliente)
    assert r.status_code == 200
    return r.json()["startups"]


def cartao(equipe_id: uuid.UUID, nome: str, situacao: str = "nao-iniciado") -> dict[str, Any]:
    documentos = [
        {"tipo": tipo, "situacao": situacao if tipo == "plano" else "nao-iniciado", "enviadoEm": None, "prazo": None}
        for tipo in DA_STARTUP
    ]
    return {"id": str(equipe_id), "nome": nome, "documentos": documentos, "listaEnviadaEm": None}


async def vincular(con: Con, mentor: Pessoa, equipe_id: uuid.UUID) -> None:
    await con.execute(
        "insert into vinculos (mentor_id, equipe_id, criado_por) values ($1, $2, $1)", mentor[1].usuario_id, equipe_id
    )


async def mentorar(entrar: Entrar, con: Con, email: str) -> Pessoa:
    cliente, acesso, _ = await entrar(email)
    await con.execute("update users set tipo = 'mentor' where id = $1", acesso.usuario_id)
    return cliente, acesso


@pytest.fixture
async def helena(entrar: Entrar, con: Con) -> Pessoa:
    return await mentorar(entrar, con, "helena@exemplo.com")


@pytest.fixture
async def ana(entrar: Entrar) -> Pessoa:
    cliente, acesso, _ = await entrar("ana@exemplo.com")
    return cliente, acesso


@pytest.fixture
async def mare(ana: Pessoa, con: Con, pool: Pool, chaves: Chaves) -> uuid.UUID:
    return await formar_equipe(con, pool, chaves, ana[1].usuario_id)


@pytest.mark.parametrize("url", [URL, f"{URL}/{ID}", f"{URL}/x"])
async def test_so_o_mentor_com_acesso_entra(url: str, entrar: Entrar, subir: Subir, con: Con) -> None:
    ana, acesso, _ = await entrar("ana@exemplo.com")

    async def resposta(cliente: Cliente) -> tuple[int, Any]:
        r = await ler(cliente, url)
        return r.status_code, r.json()

    for tipo in ("startup", "criarce"):
        await con.execute("update users set tipo = $1 where id = $2", tipo, acesso.usuario_id)
        assert await resposta(ana) == (403, {"erro": "Sua conta não tem acesso a esta área."})
    await con.execute("update users set tipo = 'mentor', acesso_encerrado_em = now()")
    assert await resposta(ana) == (403, {"erro": "Esta conta não está ativa."})
    assert await resposta(Cliente(ana.http)) == (401, {"erro": "Entre para continuar."})
    assert (await resposta(Cliente(await subir(AUTH_DESATIVADA="1"))))[0] == 404


async def test_lista_so_as_vinculadas_por_nome(
    helena: Pessoa, entrar: Entrar, mare: uuid.UUID, con: Con, pool: Pool, chaves: Chaves
) -> None:
    assert await listar(helena[0]) == []
    igor = await mentorar(entrar, con, "igor@exemplo.com")
    horta, duna, de_igor, livre = [
        await formar_equipe(con, pool, chaves, uuid.uuid4(), startup=nome)
        for nome in ("horta Viva \ud800", "Duna Azul", "Barra Nova", "Sem Mentor")
    ]
    for equipe_id in (mare, horta, duna):
        await vincular(con, helena, equipe_id)
    await vincular(con, igor, de_igor)
    esperadas = [cartao(duna, "Duna Azul"), cartao(horta, "horta Viva \ud800"), cartao(mare, "Maré Clara")]
    assert await listar(helena[0]) == esperadas
    for esperada in esperadas:
        r = await ler(helena[0], f"{URL}/{esperada['id']}")
        assert (r.status_code, r.json()) == (200, esperada)
    assert await listar(igor[0]) == [cartao(de_igor, "Barra Nova")]
    for equipe_id in (de_igor, livre):
        assert (await ler(helena[0], f"{URL}/{equipe_id}")).status_code == 403


async def test_as_duas_listas_seguem_o_nome_sem_acentos_nem_maiusculas(
    helena: Pessoa, entrar: Entrar, con: Con, pool: Pool, chaves: Chaves
) -> None:
    rafael, acesso, _ = await entrar("rafael@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    for nome in ("Zênite", "Água Viva", "ágata", "Barra Nova"):
        await vincular(con, helena, await formar_equipe(con, pool, chaves, uuid.uuid4(), startup=nome))
    da_administracao = (await ler(rafael, "/api/administracao/startups")).json()["startups"]
    for lista in (await listar(helena[0]), da_administracao):
        assert [startup["nome"] for startup in lista] == ["ágata", "Água Viva", "Barra Nova", "Zênite"]


@pytest.mark.parametrize(
    "mudanca",
    [
        "update vinculos set encerrado_em = now()",
        "update equipes set encerrada_em = now()",
    ],
)
async def test_vinculo_encerrado_ou_equipe_desfeita_vale_no_pedido_seguinte_da_mesma_sessao(
    mudanca: str, helena: Pessoa, mare: uuid.UUID, con: Con
) -> None:
    await vincular(con, helena, mare)
    assert await listar(helena[0]) == [cartao(mare, "Maré Clara")]
    await con.execute(mudanca)
    assert await listar(helena[0]) == []
    r = await ler(helena[0], f"{URL}/{mare}")
    assert (r.status_code, r.json()) == (403, SEM_VINCULO)


async def test_inexistente_sem_vinculo_encerrado_e_malformado_recebem_a_mesma_recusa(
    helena: Pessoa, mare: uuid.UUID, con: Con, pool: Pool, chaves: Chaves
) -> None:
    sem_vinculo = await formar_equipe(con, pool, chaves, uuid.uuid4(), startup="Horta Viva")
    await vincular(con, helena, mare)
    await con.execute("update vinculos set encerrado_em = now()")
    ids = [
        str(uuid.uuid4()),
        str(sem_vinculo),
        str(mare),
        "x",
        str(uuid.UUID(int=0)),
        f"{mare}0",
        "%00",
        "%F0%9F%8C%8A",
    ]
    respostas = [await ler(helena[0], f"{URL}/{id_}") for id_ in ids]
    assert respostas[0].status_code == 403 and respostas[0].json() == SEM_VINCULO
    iguais = {(r.status_code, r.content, tuple(r.headers.multi_items())) for r in respostas}
    assert len(iguais) == 1


async def test_situacao_segue_os_planos_ativos_da_equipe(
    helena: Pessoa, ana: Pessoa, mare: uuid.UUID, con: Con
) -> None:
    await vincular(con, helena, mare)
    assert await listar(helena[0]) == [cartao(mare, "Maré Clara")]
    assert (await ana[0].criar({"nome": PLANO})).status_code == 201
    iniciado = cartao(mare, "Maré Clara", "em-preenchimento")
    assert await listar(helena[0]) == [iniciado]
    assert (await ler(helena[0], f"{URL}/{mare}")).json() == iniciado
    for fora in ("archived", "tombstoned"):
        await con.execute("update entities.entity_registry set status = $1, tombstone_reason = 'teste'", fora)
        assert await listar(helena[0]) == [cartao(mare, "Maré Clara")]


@pytest.mark.parametrize("com_plano", ["Duna Azul", "Maré Clara"])
async def test_a_conta_de_uma_equipe_nao_passa_a_outra_nem_sobra_na_transacao(
    com_plano: str, helena: Pessoa, ana: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    equipes = {
        nome: await formar_equipe(
            con, pool, chaves, ana[1].usuario_id if nome == com_plano else uuid.uuid4(), startup=nome
        )
        for nome in ("Duna Azul", "Maré Clara")
    }
    await ana[0].criar({"nome": PLANO})
    for equipe_id in equipes.values():
        await vincular(con, helena, equipe_id)
    situacoes = {nome: "em-preenchimento" if nome == com_plano else "nao-iniciado" for nome in equipes}
    assert await listar(helena[0]) == [cartao(id_, nome, situacoes[nome]) for nome, id_ in equipes.items()]

    contexto = "select current_user::text, coalesce(current_setting('app.account_hash', true), '')"
    async with conexao(pool) as app:
        async with app.transaction():
            for nome, id_ in equipes.items():
                conta = account_hash(chaves, sujeito_da_equipe(id_))
                assert await tem_ativo(app, conta, "plano") == (nome == com_plano)
                assert tuple(await app.fetchrow(contexto) or ()) == ("criarce_app", "")
        assert tuple(await app.fetchrow(contexto) or ()) == ("criarce_app", "")


async def test_resposta_nao_traz_conteudo_titulo_nem_nome_do_plano(
    helena: Pessoa, ana: Pessoa, mare: uuid.UUID, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    await vincular(con, helena, mare)
    plano = (await ana[0].criar({"nome": PLANO})).json()
    gravado = await ana[0].salvar(plano["id"], "capa", {**plano["capa"], "empresa": "Empresa secreta"})
    assert gravado.json()["capa"]["empresa"] == "Empresa secreta"
    # Só as colunas da existência, e nenhuma chave de documento: se a rota pedisse mais, o banco recusaria.
    await con.execute(
        "revoke select on entities.entity_registry, entities.entity_versions, security.accounts from app_agent_rw;"
        "grant select (account_hash, entity_type, status) on entities.entity_registry to app_agent_rw"
    )
    caplog.set_level(logging.DEBUG)
    respostas = [await ler(helena[0], url) for url in (URL, f"{URL}/{mare}")]
    esperado = cartao(mare, "Maré Clara", "em-preenchimento")
    assert [r.json() for r in respostas] == [{"startups": [esperado]}, esperado]
    vistos = caplog.text + "".join(r.text + str(r.headers) for r in respostas)
    assert not [s for s in (PLANO, "secreta", plano["id"], "Fortaleza", "tracao", "ana@") if s in vistos]
    assert "Maré Clara" not in caplog.text
