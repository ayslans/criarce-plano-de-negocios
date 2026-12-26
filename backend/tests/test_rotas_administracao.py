"""Rotas `/api/administracao`: só a equipe do CriarCE."""

import logging
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any

import pytest
from conftest import (
    Cliente,
    Con,
    Entrar,
    Externo,
    Subir,
    em_fila,
    formar_equipe,
    participar,
    tabela,
    token_enviado,
)

from criarce import vinculos
from criarce.banco import Pool, conexao
from criarce.equipes.repositorio import desfazer_equipe
from criarce.login.cripto import hash_token
from criarce.login.sessoes import Acesso, acesso_da_sessao, criar_sessao
from criarce.seguranca.chaves import Chaves, account_hash

BASE = "/api/administracao"
CONVITES = f"{BASE}/convites"
VINCULOS = f"{BASE}/vinculos"
HELENA, IGOR = "helena@exemplo.com", "igor@exemplo.com"
ID = uuid.UUID(int=1)
ROTAS = [
    ("GET", CONVITES),
    ("POST", CONVITES),
    *(("POST", f"{CONVITES}/{ID}/{a}") for a in ("reenviar", "cancelar")),
    ("GET", f"{BASE}/mentores"),
    ("POST", f"{BASE}/mentores/{ID}/encerrar"),
    ("GET", f"{BASE}/startups"),
    ("POST", VINCULOS),
    ("POST", f"{VINCULOS}/{ID}/encerrar"),
    *(("POST", f"{BASE}/startups/{ID}/fases/1/{a}") for a in ("concluir", "desfazer")),
]
JA_TEM_MENTOR = {
    "erro": "Esta startup já tem mentor. Encerre o vínculo atual antes de criar outro.",
    "motivo": "ja_tem_mentor",
}
SEM_ACESSO = {"erro": "O acesso deste mentor foi encerrado. Escolha outro.", "motivo": "mentor_sem_acesso"}
DESFEITA = {"erro": "Esta equipe foi desfeita.", "motivo": "equipe_encerrada"}
FEITO = (204, None)

type Pessoa = tuple[Cliente, Acesso]


async def pedir(cliente: Cliente, metodo: str, url: str, corpo: Any = None) -> tuple[int, Any]:
    r = await cliente.gravar(metodo, url, corpo, None)
    assert r.headers["cache-control"] == "no-store"
    return r.status_code, r.json() if r.content else None


async def convidar(cliente: Cliente, email: str = HELENA) -> dict[str, Any]:
    status, convite = await pedir(cliente, "POST", CONVITES, {"email": email})
    assert status == 201
    return dict(convite)


async def listar(cliente: Cliente) -> Any:
    status, corpo = await pedir(cliente, "GET", CONVITES)
    assert status == 200
    return corpo


@pytest.fixture
async def rafael(entrar: Entrar, con: Con) -> Cliente:
    cliente, acesso, _ = await entrar("rafael@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    return cliente


@pytest.mark.parametrize(("metodo", "url"), ROTAS)
async def test_so_a_equipe_do_criarce_entra(
    metodo: str, url: str, entrar: Entrar, subir: Subir, externo: Externo, con: Con
) -> None:
    corpo = {"email": HELENA}
    ana, acesso, _ = await entrar("ana@exemplo.com")
    negado = (403, {"erro": "Sua conta não tem acesso a esta área."})
    for tipo in ("startup", "mentor"):
        await con.execute("update users set tipo = $1 where id = $2", tipo, acesso.usuario_id)
        assert await pedir(ana, metodo, url, corpo) == negado
    await con.execute("update users set tipo = 'criarce', acesso_encerrado_em = now()")
    assert await pedir(ana, metodo, url, corpo) == (403, {"erro": "Esta conta não está ativa."})
    assert await pedir(Cliente(ana.http), metodo, url, corpo) == (401, {"erro": "Entre para continuar."})
    assert (await pedir(Cliente(await subir(AUTH_DESATIVADA="1")), metodo, url, corpo))[0] == 404
    assert externo.pedidos == [] and await con.fetch("select from convites") == []


async def test_lista_os_convites_de_mentor_do_mais_novo_ao_mais_antigo_com_a_situacao(
    rafael: Cliente, con: Con, pool: Pool, chaves: Chaves
) -> None:
    assert await listar(rafael) == {"convites": [], "emailConfigurado": True}
    situacoes = {
        "pendente": "email = email",
        "nao-enviado": "enviado_em = null",
        "vencido": "enviado_em = null, expira_em = now()",
        "cancelado": "expira_em = now(), cancelado_em = now() - interval '1 minute'",
        "aceito": "expira_em = now(), cancelado_em = now(), aceito_em = now() - interval '1 hour'",
    }
    criados = {}
    for situacao, mudanca in situacoes.items():
        criados[situacao] = await convidar(rafael, f"{situacao}@exemplo.com")
        await con.execute(f"update convites set {mudanca} where id = $1", criados[situacao]["id"])
    de_equipe = await convidar(rafael, "equipe@exemplo.com")
    equipe_id = await formar_equipe(con, pool, chaves)
    await con.execute("update convites set tipo = 'equipe', equipe_id = $2 where id = $1", de_equipe["id"], equipe_id)

    lidos = (await listar(rafael))["convites"]
    assert [(c["id"], c["situacao"]) for c in lidos] == [(c["id"], s) for s, c in reversed(criados.items())]
    assert lidos[-1] == criados["pendente"]
    # O aceito também tem data de cancelamento: vale a do aceite.
    datas = await con.fetchrow(
        "select max(cancelado_em) filter (where aceito_em is null) as cancelado, max(aceito_em) as aceito from convites"
    )
    assert datas
    encerrados = {c["situacao"]: c["encerradoEm"] and datetime.fromisoformat(c["encerradoEm"]) for c in lidos}
    assert encerrados == {**dict.fromkeys(situacoes), **datas}


@pytest.mark.parametrize("corpo", [{"email": "helena"}, {"email": f"{HELENA}\nx"}, {"email": None}, {}, None, b"{"])
async def test_email_invalido_responde_400_sem_enviar(corpo: Any, rafael: Cliente, externo: Externo, con: Con) -> None:
    assert await pedir(rafael, "POST", CONVITES, corpo) == (400, {"erro": "Informe um e-mail válido."})
    assert externo.pedidos == [] and await con.fetch("select from convites") == []


async def test_sem_a_chave_do_resend_convidar_e_reenviar_explicam_e_cancelar_funciona(
    rafael: Cliente, subir: Subir, con: Con
) -> None:
    convite = await convidar(rafael)
    await con.execute("update convites set enviado_em = null")
    rafael.http = await subir(RESEND_API_KEY="")
    texto = "O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso."
    recusa = (409, {"erro": texto, "motivo": "email_nao_configurado"})
    assert await pedir(rafael, "POST", CONVITES, {"email": "bia@exemplo.com"}) == recusa
    assert await pedir(rafael, "POST", f"{CONVITES}/{convite['id']}/reenviar") == recusa
    nao_enviado = {**convite, "situacao": "nao-enviado"}
    assert await listar(rafael) == {"convites": [nao_enviado], "emailConfigurado": False}
    status, cancelado = await pedir(rafael, "POST", f"{CONVITES}/{convite['id']}/cancelar")
    assert (status, cancelado) == (200, {**convite, "situacao": "cancelado", "encerradoEm": cancelado["encerradoEm"]})
    assert datetime.fromisoformat(cancelado["encerradoEm"]) == await con.fetchval("select cancelado_em from convites")


async def test_cancelar_duas_vezes_devolve_o_mesmo_estado_e_o_cancelado_nao_e_reenviado(
    rafael: Cliente, externo: Externo, con: Con
) -> None:
    url = f"{CONVITES}/{(await convidar(rafael))['id']}"
    primeiro = await pedir(rafael, "POST", f"{url}/cancelar")
    antes = await con.fetch("select * from convites")
    assert primeiro[1]["situacao"] == "cancelado"
    assert await pedir(rafael, "POST", f"{url}/cancelar") == primeiro
    status, corpo = await pedir(rafael, "POST", f"{url}/reenviar")
    assert (status, corpo["motivo"]) == (409, "convite_cancelado")
    assert await con.fetch("select * from convites") == antes and len(externo.pedidos) == 1


@pytest.mark.parametrize("acao", ["reenviar", "cancelar"])
async def test_convite_aceito_inexistente_ou_de_equipe_nao_muda(
    acao: str, rafael: Cliente, externo: Externo, con: Con, pool: Pool, chaves: Chaves
) -> None:
    inexistente = (404, {"erro": "Convite não encontrado."})
    assert await pedir(rafael, "POST", f"{CONVITES}/{ID}/{acao}") == inexistente
    assert (await pedir(rafael, "POST", f"{CONVITES}/x/{acao}"))[0] == 400
    url = f"{CONVITES}/{(await convidar(rafael))['id']}/{acao}"
    equipe_id = await formar_equipe(con, pool, chaves)
    await con.execute("update convites set tipo = 'equipe', equipe_id = $1", equipe_id)
    assert await pedir(rafael, "POST", url) == inexistente
    await con.execute("update convites set tipo = 'mentor', equipe_id = null, aceito_em = now()")
    status, corpo = await pedir(rafael, "POST", url)
    assert (status, corpo["motivo"]) == (409, "convite_aceito")
    assert len(externo.pedidos) == 1


async def test_vencido_pode_ser_reenviado(rafael: Cliente, con: Con) -> None:
    convite = await convidar(rafael)
    await con.execute("update convites set enviado_em = now() - interval '8 days', expira_em = now()")
    status, renovado = await pedir(rafael, "POST", f"{CONVITES}/{convite['id']}/reenviar")
    assert (status, renovado["situacao"], renovado["criadoEm"]) == (200, "pendente", convite["criadoEm"])


# Vínculos e encerramento de acesso.


async def mentorar(entrar: Entrar, con: Con, email: str, nome: str) -> Pessoa:
    cliente, acesso, _ = await entrar(email)
    await con.execute("update users set tipo = 'mentor', name = $2 where id = $1", acesso.usuario_id, nome)
    return cliente, acesso


@pytest.fixture
async def helena(entrar: Entrar, con: Con) -> Pessoa:
    return await mentorar(entrar, con, HELENA, "Helena Prado")


@pytest.fixture
async def igor(entrar: Entrar, con: Con) -> Pessoa:
    return await mentorar(entrar, con, IGOR, "Igor Lemos")


@pytest.fixture
async def mare(entrar: Entrar, con: Con, pool: Pool, chaves: Chaves) -> uuid.UUID:
    _, ana, _ = await entrar("ana@exemplo.com")
    return await formar_equipe(con, pool, chaves, ana.usuario_id)


async def vincular(quem: Cliente, mentor: Pessoa, equipe_id: uuid.UUID) -> tuple[int, Any]:
    corpo = {"mentorId": str(mentor[1].usuario_id), "equipeId": str(equipe_id)}
    return await pedir(quem, "POST", VINCULOS, corpo)


async def encerrar_acesso(quem: Cliente, mentor: Pessoa) -> tuple[int, Any]:
    return await pedir(quem, "POST", f"{BASE}/mentores/{mentor[1].usuario_id}/encerrar")


async def ha(pool: Pool, mentor: Pessoa, equipe_id: uuid.UUID) -> bool:
    async with conexao(pool) as con:
        return await vinculos.ha_vinculo(con, mentor[1].usuario_id, equipe_id)


async def ativos(con: Con) -> list[uuid.UUID]:
    return [v["mentor_id"] for v in await con.fetch("select mentor_id from vinculos where encerrado_em is null")]


async def atos(con: Con) -> list[str]:
    nomes = [a["action_name"] for a in await tabela(con, "audit.agent_action_log")]
    return [n for n in nomes if n.startswith(("vinculo.", "mentor."))]


async def test_vincular_encerrar_e_trocar_de_mentor_aparecem_nas_duas_listas(
    rafael: Cliente, helena: Pessoa, igor: Pessoa, mare: uuid.UUID, con: Con, pool: Pool, chaves: Chaves
) -> None:
    await participar(con, mare, uuid.uuid4())
    ex_colega = uuid.uuid4()
    await participar(con, mare, ex_colega)
    await con.execute("update equipe_pessoas set saida_em = now() where usuario_id = $1", ex_colega)
    horta = await formar_equipe(con, pool, chaves, uuid.uuid4(), startup="Horta Viva \ud800")
    encerrada = await formar_equipe(con, pool, chaves, uuid.uuid4(), startup="Duna Azul")
    await con.execute("update equipes set encerrada_em = now() where id = $1", encerrada)

    status, criado = await vincular(rafael, helena, mare)
    assert status == 201 and list(criado) == ["id"]
    # Repetir o mesmo par devolve o mesmo vínculo.
    assert await vincular(rafael, helena, mare) == (200, criado)
    helena_id, igor_id = str(helena[1].usuario_id), str(igor[1].usuario_id)
    mentores = [
        {"id": helena_id, "nome": "Helena Prado", "email": HELENA, "ativo": True, "startups": 1},
        {"id": igor_id, "nome": "Igor Lemos", "email": IGOR, "ativo": True, "startups": 0},
    ]
    assert await pedir(rafael, "GET", f"{BASE}/mentores") == (200, {"mentores": mentores})
    sem_mentor = {"mentor": None, "vinculoId": None}
    # As fases 2 e 5 ficam de fora: quem as conclui é o aceite do documento.
    fases = [{"numero": n, "concluidaEm": None, "por": None} for n in (1, 3, 4, 6, 7, 8, 9, 10, 11)]
    da_horta = {"id": str(horta), "nome": "Horta Viva \ud800", "pessoas": 1, "fases": fases, **sem_mentor}
    da_mare = {"id": str(mare), "nome": "Maré Clara", "pessoas": 2, "fases": fases}
    com_helena = {"mentor": {"id": helena_id, "nome": "Helena Prado"}, "vinculoId": criado["id"]}
    assert await pedir(rafael, "GET", f"{BASE}/startups") == (
        200,
        {"startups": [da_horta, {**da_mare, **com_helena}]},
    )

    assert await vincular(rafael, igor, mare) == (409, JA_TEM_MENTOR)
    assert await ha(pool, helena, mare) and not await ha(pool, igor, mare) and not await ha(pool, helena, horta)
    # O encerramento vale no pedido seguinte, e repetir não muda nada.
    assert [await pedir(rafael, "POST", f"{VINCULOS}/{criado['id']}/encerrar") for _ in range(2)] == [FEITO] * 2
    assert not await ha(pool, helena, mare)
    assert await pedir(rafael, "GET", f"{BASE}/startups") == (
        200,
        {"startups": [da_horta, {**da_mare, **sem_mentor}]},
    )
    status, outro = await vincular(rafael, igor, mare)
    assert status == 201 and outro != criado
    # Um encerramento atrasado do vínculo antigo não alcança o novo.
    assert await pedir(rafael, "POST", f"{VINCULOS}/{criado['id']}/encerrar") == FEITO
    assert await ha(pool, igor, mare) and await ativos(con) == [igor[1].usuario_id]
    linhas = await con.fetch("select criado_por, encerrado_por, encerrado_em from vinculos order by criado_em")
    autor = await con.fetchval("select id from users where email = 'rafael@exemplo.com'")
    assert [(v["criado_por"], v["encerrado_por"]) for v in linhas] == [(autor, autor), (autor, None)]
    assert await atos(con) == ["vinculo.criar", "vinculo.encerrar", "vinculo.criar"]


async def test_vincular_recusa_mentor_sem_acesso_equipe_desfeita_e_ids_que_nao_valem(
    rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con
) -> None:
    ana = await con.fetchval("select id from users where email = 'ana@exemplo.com'")
    mentor, equipe = str(helena[1].usuario_id), str(mare)
    sem_mentor, sem_startup = {"erro": "Mentor não encontrado."}, {"erro": "Startup não encontrada."}
    for mentor_id, equipe_id, resposta in (
        (str(ID), equipe, (404, sem_mentor)),
        (str(ana), equipe, (404, sem_mentor)),
        (mentor, str(ID), (404, sem_startup)),
        ("x", equipe, (400, {"erro": "Pedido inválido."})),
        (None, equipe, (400, {"erro": "Pedido inválido."})),
    ):
        assert await pedir(rafael, "POST", VINCULOS, {"mentorId": mentor_id, "equipeId": equipe_id}) == resposta
    for corpo in ({}, None, b"{"):
        assert (await pedir(rafael, "POST", VINCULOS, corpo))[0] == 400
    assert await pedir(rafael, "POST", f"{VINCULOS}/{ID}/encerrar") == (404, {"erro": "Vínculo não encontrado."})
    for id_ in (ID, ana):
        assert await pedir(rafael, "POST", f"{BASE}/mentores/{id_}/encerrar") == (404, sem_mentor)
    for url in (f"{VINCULOS}/x/encerrar", f"{BASE}/mentores/x/encerrar"):
        assert await pedir(rafael, "POST", url) == (400, {"erro": "Pedido inválido."})

    await con.execute("update users set acesso_encerrado_em = now() where id = $1", helena[1].usuario_id)
    assert await vincular(rafael, helena, mare) == (409, SEM_ACESSO)
    await con.execute("update equipes set encerrada_em = now()")
    assert await vincular(rafael, helena, mare) == (409, DESFEITA)
    assert await con.fetch("select from vinculos") == [] and await atos(con) == []


@pytest.mark.parametrize(
    "mudanca",
    [
        "update vinculos set encerrado_em = now()",
        "update users set acesso_encerrado_em = now() where tipo = 'mentor'",
        "update users set tipo = 'startup' where tipo = 'mentor'",
        "update equipes set encerrada_em = now()",
    ],
)
async def test_ha_vinculo_confere_o_vinculo_o_mentor_e_a_equipe(
    mudanca: str, rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con, pool: Pool
) -> None:
    await vincular(rafael, helena, mare)
    assert await ha(pool, helena, mare)
    # Uma por vez, e sem as outras: cada condição basta para negar.
    await con.execute(mudanca)
    assert not await ha(pool, helena, mare)


async def test_encerrar_o_acesso_termina_sessoes_vinculos_e_convites_e_so_um_convite_novo_reativa(
    rafael: Cliente, helena: Pessoa, igor: Pessoa, mare: uuid.UUID, entrar: Entrar, externo: Externo, con: Con
) -> None:
    async def conta(cliente: Cliente) -> tuple[int, Any]:
        return await pedir(cliente, "GET", "/api/conta")

    async def aceitar(cliente: Cliente, token: str) -> tuple[int, Any]:
        return await pedir(cliente, "POST", "/api/convites/aceitar", {"token": token, "nome": "Helena Prado"})

    await vincular(rafael, helena, mare)
    await convidar(rafael)
    antigo = token_enviado(externo)
    await convidar(rafael, IGOR)
    segunda, _, _ = await entrar(HELENA)
    contagens = "select (select count(*) from users), (select count(*) from sessoes), (select count(*) from convites)"
    antes = await con.fetchrow(contagens)

    assert [await encerrar_acesso(rafael, helena) for _ in range(2)] == [FEITO] * 2
    # As duas sessões abertas caem no pedido seguinte, e as dos outros continuam.
    assert [(await conta(c))[0] for c in (helena[0], segunda, igor[0], rafael)] == [401, 401, 200, 200]
    assert await ativos(con) == []
    convites = {c["email"]: c["situacao"] for c in (await listar(rafael))["convites"]}
    assert convites == {HELENA: "cancelado", IGOR: "pendente"}
    da_helena = {"id": str(helena[1].usuario_id), "nome": "Helena Prado", "email": HELENA}
    (lida, _) = (await pedir(rafael, "GET", f"{BASE}/mentores"))[1]["mentores"]
    assert lida == {**da_helena, "ativo": False, "startups": 0}
    assert await con.fetchrow(contagens) == antes and await con.fetchval("select count(*) from vinculos") == 1
    assert await atos(con) == ["vinculo.criar", "mentor.encerrar"]

    # Ela ainda entra, só lê a conta, e o convite antigo não serve.
    de_volta, _, _ = await entrar(HELENA)
    assert await conta(de_volta) == (200, {"tipo": "mentor", "nome": "Helena Prado", "ativo": False})
    for url in ("/api/plans", "/api/equipe", "/api/jornada", f"{BASE}/startups"):
        assert await pedir(de_volta, "GET", url) == (403, {"erro": "Esta conta não está ativa."})
    assert (await aceitar(de_volta, antigo))[0] == 409

    await con.execute("update convites set enviado_em = enviado_em - interval '1 minute'")
    novo = await convidar(rafael)
    # Uma repetição atrasada do encerramento não cancela o convite que veio depois.
    assert await encerrar_acesso(rafael, helena) == FEITO
    assert (await listar(rafael))["convites"][0] == novo
    assert await aceitar(de_volta, token_enviado(externo)) == (200, {"tipo": "mentor"})
    (lida, _) = (await pedir(rafael, "GET", f"{BASE}/mentores"))[1]["mentores"]
    assert lida == {**da_helena, "ativo": True, "startups": 0}
    assert await ativos(con) == [] and (await conta(helena[0]))[0] == 401


@pytest.mark.parametrize("quebrada", ["update sessoes", "update vinculos", "update convites", "insert into audit"])
async def test_falha_no_meio_do_encerramento_de_acesso_nao_deixa_efeito(
    quebrada: str, rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con, pool: Pool
) -> None:
    await vincular(rafael, helena, mare)
    await convidar(rafael)
    alvo = {"insert into audit": "audit.agent_action_log"}.get(quebrada, quebrada.split()[-1])
    await con.execute(
        "create function quebrar() returns trigger language plpgsql as $$ begin raise 'falha'; end $$;"
        f"create trigger quebrar before {quebrada.split()[0]} on {alvo} for each row execute function quebrar()"
    )
    tabelas = ("users", "sessoes", "vinculos", "convites", "audit.agent_action_log")
    antes = [await con.fetch(f"select * from {t}") for t in tabelas]
    assert (await encerrar_acesso(rafael, helena))[0] == 500
    assert [await con.fetch(f"select * from {t}") for t in tabelas] == antes
    assert await ha(pool, helena, mare)


async def test_email_trocado_durante_o_encerramento_pede_nova_tentativa(
    rafael: Cliente, helena: Pessoa, con: Con, pool: Pool
) -> None:
    async def trocar() -> None:
        await con.execute("update users set email = 'helena.prado@exemplo.com' where id = $1", helena[1].usuario_id)

    recusa = {"erro": "O e-mail desta conta acabou de mudar. Tente novamente.", "motivo": "email_mudou"}
    assert await em_fila(con, pool, trocar, encerrar_acesso(rafael, helena)) == [(409, recusa)]
    assert await con.fetchval("select acesso_encerrado_em from users where id = $1", helena[1].usuario_id) is None
    assert (await pedir(helena[0], "GET", "/api/conta"))[0] == 200 and await atos(con) == []
    assert await encerrar_acesso(rafael, helena) == FEITO


async def test_desfazer_a_equipe_encerra_o_vinculo_e_mantem_a_linha(
    rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con, pool: Pool, chaves: Chaves
) -> None:
    await vincular(rafael, helena, mare)
    ana = await con.fetchval("select id from users where email = 'ana@exemplo.com'")
    await desfazer_equipe(pool, chaves, mare, Acesso(ana, "a" * 64))
    assert not await ha(pool, helena, mare)
    (linha,) = await con.fetch("select encerrado_por, encerrado_em is not null as encerrado from vinculos")
    assert tuple(linha) == (ana, True)
    assert (await pedir(rafael, "GET", f"{BASE}/startups"))[1] == {"startups": []}


async def test_auditoria_dos_vinculos_guarda_so_ids_na_conta_de_quem_age(
    rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con, chaves: Chaves, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    ids = [(await vincular(rafael, helena, mare))[1]["id"]]
    await pedir(rafael, "POST", f"{VINCULOS}/{ids[0]}/encerrar")
    ids.append((await vincular(rafael, helena, mare))[1]["id"])
    await encerrar_acesso(rafael, helena)
    adm = account_hash(chaves, str(await con.fetchval("select id from users where tipo = 'criarce'")))
    linhas = await tabela(con, "audit.agent_action_log")
    assert [(a["account_hash"], a["action_name"], a["metadata"]) for a in linhas] == [
        (adm, "vinculo.criar", {"vinculo": ids[0]}),
        (adm, "vinculo.encerrar", {"vinculo": ids[0]}),
        (adm, "vinculo.criar", {"vinculo": ids[1]}),
        (adm, "mentor.encerrar", {"mentor": str(helena[1].usuario_id)}),
    ]
    assert not [s for s in (HELENA, "Helena Prado", "Maré", "rafael@") if s in caplog.text]


# Simultâneos: conexões reais. A trava que o teste segura é a que os dois pedidos disputam, com as anteriores já deles.

type Travar = Callable[[], Awaitable[Any]]


def segurar(con: Con, consulta: str) -> Travar:
    return lambda: con.execute(f"{consulta} for update")


@pytest.mark.parametrize("mesmo", [True, False])
async def test_dois_vinculos_simultaneos_deixam_um_ativo(
    mesmo: bool, rafael: Cliente, helena: Pessoa, igor: Pessoa, mare: uuid.UUID, con: Con, pool: Pool
) -> None:
    pedidos = [vincular(rafael, helena, mare), vincular(rafael, helena if mesmo else igor, mare)]
    um, outro = await em_fila(con, pool, segurar(con, "select from equipes"), *pedidos)
    assert (um[0], outro) == (201, (200, um[1]) if mesmo else (409, JA_TEM_MENTOR))
    assert await ativos(con) == [helena[1].usuario_id] and await atos(con) == ["vinculo.criar"]


@pytest.mark.parametrize("primeiro", ["vincular", "encerrar"])
async def test_vincular_e_encerrar_o_acesso_nunca_deixam_vinculo_ativo(
    primeiro: str, rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con, pool: Pool
) -> None:
    pedidos = [vincular(rafael, helena, mare), encerrar_acesso(rafael, helena)]
    if primeiro == "encerrar":
        pedidos.reverse()
    travar = segurar(con, "select from users where tipo = 'mentor'")
    um, outro = await em_fila(con, pool, travar, *pedidos)
    if primeiro == "vincular":
        assert (um[0], outro) == (201, FEITO)
    else:
        assert (um, outro) == (FEITO, (409, SEM_ACESSO))
    assert await ativos(con) == [] and not await ha(pool, helena, mare)


@pytest.mark.parametrize("primeiro", ["vincular", "desfazer"])
async def test_vincular_e_desfazer_a_equipe_nunca_deixam_vinculo_ativo(
    primeiro: str, rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con, pool: Pool, chaves: Chaves
) -> None:
    pedidos: list[Awaitable[Any]] = [vincular(rafael, helena, mare), desfazer_equipe(pool, chaves, mare)]
    if primeiro == "desfazer":
        pedidos.reverse()
    um, outro = await em_fila(con, pool, segurar(con, "select from equipes"), *pedidos)
    if primeiro == "vincular":
        assert (um[0], outro) == (201, 0)
    else:
        assert (um, outro) == (0, (409, DESFEITA))
    assert await ativos(con) == [] and not await ha(pool, helena, mare)


@pytest.mark.parametrize("acao", ["acesso", "vinculo"])
@pytest.mark.parametrize("primeiro", ["desfazer", "encerrar"])
async def test_desfazer_a_equipe_e_encerrar_disputam_o_mesmo_vinculo_e_os_dois_terminam(
    primeiro: str,
    acao: str,
    rafael: Cliente,
    helena: Pessoa,
    mare: uuid.UUID,
    con: Con,
    pool: Pool,
    chaves: Chaves,
) -> None:
    _, criado = await vincular(rafael, helena, mare)
    encerrar = (
        encerrar_acesso(rafael, helena)
        if acao == "acesso"
        else pedir(rafael, "POST", f"{VINCULOS}/{criado['id']}/encerrar")
    )
    pedidos: list[Awaitable[Any]] = [desfazer_equipe(pool, chaves, mare), encerrar]
    if primeiro == "encerrar":
        pedidos.reverse()
    respostas = await em_fila(con, pool, segurar(con, "select from vinculos"), *pedidos)
    assert respostas == ([0, FEITO] if primeiro == "desfazer" else [FEITO, 0])
    assert await ativos(con) == [] and await con.fetchval("select count(*) from vinculos") == 1


@pytest.mark.parametrize("primeiro", ["login", "encerrar"])
async def test_login_durante_o_encerramento_do_acesso_nunca_deixa_sessao_ativa(
    primeiro: str, rafael: Cliente, helena: Pessoa, mare: uuid.UUID, con: Con, pool: Pool
) -> None:
    await vincular(rafael, helena, mare)
    login, encerrar = criar_sessao(pool, helena[1].usuario_id), encerrar_acesso(rafael, helena)
    if primeiro == "login":
        # O login para com a sessão gravada e ainda sem commit: o encerramento precisa esperar por ela para vê-la.
        # O nome põe o gatilho depois do que confere a chave estrangeira.
        await con.execute(
            "create function esperar() returns trigger language plpgsql as"
            " $$ begin perform pg_advisory_xact_lock(1); return null; end $$;"
            "create trigger zz_esperar after insert on sessoes for each row execute function esperar()"
        )
        token, resposta = await em_fila(
            con, pool, lambda: con.execute("select pg_advisory_xact_lock(1)"), login, encerrar
        )
    else:
        # O encerramento para já com as sessões terminadas: o login precisa esperar por ele.
        resposta, token = await em_fila(con, pool, segurar(con, "select from vinculos"), encerrar, login)
    assert resposta == FEITO
    abertas = await con.fetch(
        "select token_hash from sessoes where user_id = $1 and encerrada_em is null", helena[1].usuario_id
    )
    # Quem entra depois do encerramento tem sessão, mas só para ver que a conta não está ativa.
    assert [s["token_hash"] for s in abertas] == ([] if primeiro == "login" else [hash_token(token)])
    acesso = await acesso_da_sessao(pool, hash_token(token))
    assert acesso is None if primeiro == "login" else acesso and acesso.encerrado


@pytest.mark.parametrize("ativa", [True, False])
@pytest.mark.parametrize("primeiro", ["aceite", "encerrar"])
async def test_encerrar_o_acesso_e_aceitar_um_convite_terminam_em_um_resultado_coerente(
    primeiro: str,
    ativa: bool,
    rafael: Cliente,
    helena: Pessoa,
    mare: uuid.UUID,
    externo: Externo,
    con: Con,
    pool: Pool,
) -> None:
    await vincular(rafael, helena, mare)
    if not ativa:
        await encerrar_acesso(rafael, helena)
        # A conta encerrada entra de novo para aceitar o convite.
        await con.execute("update sessoes set encerrada_em = null")
    await convidar(rafael)
    aceite = {"token": token_enviado(externo), "nome": "Helena Prado"}
    pedidos = [pedir(helena[0], "POST", "/api/convites/aceitar", aceite), encerrar_acesso(rafael, helena)]
    if primeiro == "encerrar":
        pedidos.reverse()
    um, outro = await em_fila(con, pool, segurar(con, "select from convites"), *pedidos)

    encerrada = await con.fetchval("select acesso_encerrado_em is not null from users where tipo = 'mentor'")
    abertas = await con.fetchval(
        "select count(*) from sessoes where user_id = $1 and encerrada_em is null", helena[1].usuario_id
    )
    if primeiro == "aceite":
        assert (um, outro) == ((200, {"tipo": "mentor"}), FEITO)
        assert (encerrada, abertas) == (True, 0)
    elif ativa:
        assert (um, outro[0], outro[1]["motivo"]) == (FEITO, 409, "indisponivel")
        assert (encerrada, abertas) == (True, 0)
    else:
        # Já encerrada: a repetição não mexe no convite novo, que reativa o acesso.
        assert (um, outro) == (FEITO, (200, {"tipo": "mentor"}))
        assert (encerrada, abertas) == (False, 1)
    # Em nenhum dos casos o vínculo antigo volta.
    assert await ativos(con) == [] and not await ha(pool, helena, mare)
