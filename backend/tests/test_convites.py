"""Convite de mentor: envio, limites, consulta e aceite."""

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Any

import httpx
import pytest
from conftest import (
    ENV,
    ORIGEM,
    Cliente,
    Con,
    Entrar,
    Externo,
    Subir,
    app_de,
    em_fila,
    formar_equipe,
    mudar_durante,
    tabela,
    token_enviado,
)

from criarce.banco import Pool, conexao
from criarce.convites.repositorio import convidar as reservar_convite
from criarce.convites.repositorio import marcar_envio
from criarce.login.cripto import hash_token
from criarce.login.sessoes import Acesso
from criarce.login.usuarios import LoginGoogle, gravar_login_google
from criarce.seguranca.chaves import Chaves, account_hash

CONVITES = "/api/administracao/convites"
HELENA = "helena@exemplo.com"
NOME = "Helena Prado"
INDISPONIVEL = "Este convite não está mais disponível. Peça um novo a quem convidou você."
OUTRO_EMAIL = "Este convite é de outro e-mail. Para aceitar, entre com o e-mail que recebeu o convite."
OUTRO_USO = "Esta conta já é usada de outra forma. Entre com outro e-mail e peça um novo convite."
LIMITE = "Este endereço recebeu um convite há pouco. Aguarde para enviar outro."

type Resposta = tuple[int, Any]


@pytest.fixture
async def rafael(entrar: Entrar, con: Con) -> Cliente:
    cliente, acesso, _ = await entrar("rafael@exemplo.com")
    await con.execute("update users set tipo = 'criarce', name = 'Rafael Nunes' where id = $1", acesso.usuario_id)
    return cliente


@pytest.fixture
async def helena(entrar: Entrar) -> tuple[Cliente, Acesso]:
    cliente, acesso, _ = await entrar(HELENA)
    return cliente, acesso


async def post(cliente: Cliente, url: str, corpo: Any = None) -> Resposta:
    r = await cliente.gravar("POST", url, corpo, None)
    return r.status_code, r.json()


async def convidar(cliente: Cliente, email: str = HELENA) -> Resposta:
    return await post(cliente, CONVITES, {"email": email})


async def receber(rafael: Cliente, externo: Externo, email: str = HELENA) -> str:
    assert (await convidar(rafael, email))[0] in (200, 201)
    return token_enviado(externo)


async def consultar(cliente: Cliente, token: str) -> Resposta:
    return await post(cliente, "/api/convites/consultar", {"token": token})


async def aceitar(cliente: Cliente, token: str, nome: str = NOME) -> Resposta:
    return await post(cliente, "/api/convites/aceitar", {"token": token, "nome": nome})


async def passar(con: Con, intervalo: str) -> None:
    datas = ("criado_em", "expira_em", "enviado_em", "janela_em", "cancelado_em")
    await con.execute(f"update convites set {', '.join(f"{d} = {d} - interval '{intervalo}'" for d in datas)}")


async def pessoa(con: Con, acesso: Acesso) -> tuple[Any, ...]:
    linha = await con.fetchrow(
        "select tipo, name, acesso_encerrado_em is null from users where id = $1", acesso.usuario_id
    )
    assert linha
    return tuple(linha)


# Aceite


async def test_convite_vale_uma_vez_e_repetir_pela_mesma_pessoa_da_o_mesmo_resultado(
    rafael: Cliente, helena: tuple[Cliente, Acesso], entrar: Entrar, externo: Externo, con: Con
) -> None:
    cliente, acesso = helena
    token = await receber(rafael, externo)
    valido = {"situacao": "valido", "tipo": "mentor", "nomeSugerido": None}
    assert await consultar(cliente, token) == (200, valido)
    assert await aceitar(cliente, token, f" {NOME}\u00a0") == (200, {"tipo": "mentor"})
    assert await pessoa(con, acesso) == ("mentor", NOME, True)
    antes = await con.fetch("select * from convites")

    # A resposta se perdeu: a pessoa confere e aceita de novo, e nada muda.
    assert await consultar(cliente, token) == (200, {**valido, "nomeSugerido": NOME})
    assert await aceitar(cliente, token, "Outro Nome") == (200, {"tipo": "mentor"})
    assert await pessoa(con, acesso) == ("mentor", NOME, True)
    assert await con.fetch("select * from convites") == antes

    bia, _, _ = await entrar("bia@exemplo.com")
    assert await consultar(bia, token) == (200, {"situacao": "indisponivel"})
    assert await aceitar(bia, token) == (409, {"erro": INDISPONIVEL, "motivo": "indisponivel"})


@pytest.mark.parametrize("caso", ["vencido", "cancelado", "substituido", "desconhecido"])
async def test_convite_que_nao_vale_mais_recebe_sempre_a_mesma_resposta(
    caso: str, rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo, con: Con
) -> None:
    cliente, acesso = helena
    token = await receber(rafael, externo)
    id_ = await con.fetchval("select id from convites")
    if caso == "vencido":
        await passar(con, "7 days")
    elif caso == "cancelado":
        assert (await post(rafael, f"{CONVITES}/{id_}/cancelar"))[0] == 200
    elif caso == "substituido":
        await passar(con, "1 minute")
        assert (await post(rafael, f"{CONVITES}/{id_}/reenviar"))[0] == 200
    else:
        token = "x" * 43
    assert await consultar(cliente, token) == (200, {"situacao": "indisponivel"})
    assert await aceitar(cliente, token) == (409, {"erro": INDISPONIVEL, "motivo": "indisponivel"})
    assert await pessoa(con, acesso) == ("startup", None, True)


async def test_email_com_maiusculas_e_espacos_vale_para_a_mesma_pessoa(
    rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo, con: Con
) -> None:
    status, convite = await convidar(rafael, " \u00a0Helena@Exemplo.COM ")
    assert (status, convite["email"], externo.email["to"]) == (201, HELENA, HELENA)
    assert (await convidar(rafael))[1]["id"] == convite["id"]
    # Uma conta antiga, gravada sem a normalização de hoje.
    await con.execute("update users set email = ' Helena@Exemplo.com' where email = $1", HELENA)
    assert await aceitar(helena[0], token_enviado(externo)) == (200, {"tipo": "mentor"})


@pytest.mark.parametrize("caso", ["outra pessoa", "sem confirmar"])
async def test_outro_email_ou_email_sem_confirmar_nao_aceita_nem_ve_o_endereco_convidado(
    caso: str, rafael: Cliente, entrar: Entrar, externo: Externo, con: Con
) -> None:
    token = await receber(rafael, externo)
    cliente, acesso, _ = await entrar("bia@exemplo.com" if caso == "outra pessoa" else HELENA)
    if caso == "sem confirmar":
        await con.execute("update users set email_verified = false where id = $1", acesso.usuario_id)
    assert await consultar(cliente, token) == (200, {"situacao": "outro-email"})
    assert await aceitar(cliente, token) == (409, {"erro": OUTRO_EMAIL, "motivo": "outro_email"})
    assert await pessoa(con, acesso) == ("startup", None, True)
    assert await con.fetchval("select aceito_em from convites") is None


async def test_dois_aceites_simultaneos_deixam_um_efeito(
    rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo, con: Con, pool: Pool
) -> None:
    cliente, acesso = helena
    await con.execute("update users set acesso_encerrado_em = now() where id = $1", acesso.usuario_id)
    token = await receber(rafael, externo)
    pedidos = [aceitar(cliente, token, nome) for nome in ("Helena A", "Helena B")]
    respostas = await em_fila(con, pool, lambda: con.execute("select from convites for update"), *pedidos)
    assert respostas == [(200, {"tipo": "mentor"})] * 2
    assert (await pessoa(con, acesso))[1] in ("Helena A", "Helena B")
    aceites = [a for a in await tabela(con, "audit.agent_action_log") if a["action_name"] == "convite.aceitar"]
    assert len(aceites) == 1


@pytest.mark.parametrize("caso", ["com documentos", "criarce", "em equipe"])
async def test_conta_usada_de_outra_forma_e_recusada_com_explicacao(
    caso: str,
    rafael: Cliente,
    helena: tuple[Cliente, Acesso],
    externo: Externo,
    con: Con,
    pool: Pool,
    chaves: Chaves,
) -> None:
    cliente, acesso = helena
    if caso == "criarce":
        await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    elif caso == "em equipe":
        await formar_equipe(con, pool, chaves, acesso.usuario_id)
    else:
        assert (await cliente.criar({"nome": "Plano"})).status_code == 201
    antes = await pessoa(con, acesso)
    token = await receber(rafael, externo)
    assert await consultar(cliente, token) == (200, {"situacao": "recusado", "texto": OUTRO_USO})
    assert await aceitar(cliente, token) == (409, {"erro": OUTRO_USO, "motivo": "recusado"})
    assert await pessoa(con, acesso) == antes
    assert await con.fetchval("select aceito_em from convites") is None


async def test_aceite_espera_a_pessoa_que_esta_entrando_em_uma_equipe(
    rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo, con: Con, pool: Pool, chaves: Chaves
) -> None:
    cliente, acesso = helena
    token = await receber(rafael, externo)
    resultado = await mudar_durante(
        con,
        acesso.usuario_id,
        aceitar(cliente, token),
        lambda: formar_equipe(con, pool, chaves, acesso.usuario_id),
    )
    assert resultado == (409, {"erro": OUTRO_USO, "motivo": "recusado"})
    assert await pessoa(con, acesso) == ("startup", None, True)


async def test_ato_administrativo_e_auditado_na_conta_da_pessoa_e_nao_na_da_equipe(
    rafael: Cliente, con: Con, pool: Pool, chaves: Chaves
) -> None:
    rafael_id = await con.fetchval("select id from users where email = 'rafael@exemplo.com'")
    await formar_equipe(con, pool, chaves, rafael_id)
    assert (await convidar(rafael))[0] == 201
    atos = [a for a in await tabela(con, "audit.agent_action_log") if a["action_name"].startswith("convite.")]
    assert atos and {a["account_hash"] for a in atos} == {account_hash(chaves, str(rafael_id))}


async def test_conta_encerrada_e_reativada_so_por_um_convite_novo(
    rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo, con: Con
) -> None:
    cliente, acesso = helena
    usado = await receber(rafael, externo)
    await aceitar(cliente, usado)
    await con.execute("update users set acesso_encerrado_em = now() where id = $1", acesso.usuario_id)
    assert await consultar(cliente, usado) == (200, {"situacao": "indisponivel"})
    assert (await aceitar(cliente, usado))[0] == 409
    assert await pessoa(con, acesso) == ("mentor", NOME, False)

    await passar(con, "1 minute")
    novo = await receber(rafael, externo)
    assert await consultar(cliente, novo) == (200, {"situacao": "valido", "tipo": "mentor", "nomeSugerido": NOME})
    assert await aceitar(cliente, novo) == (200, {"tipo": "mentor"})
    assert await pessoa(con, acesso) == ("mentor", NOME, True)


async def test_login_google_depois_do_aceite_mantem_o_nome_confirmado(
    rafael: Cliente, externo: Externo, entrar: Entrar, pool: Pool, con: Con
) -> None:
    google = LoginGoogle("sub-1", HELENA, "Nome do Google", "https://exemplo.com/1.png")
    usuario_id = await gravar_login_google(pool, google)
    cliente, acesso, _ = await entrar(HELENA)
    assert acesso.usuario_id == usuario_id
    assert await aceitar(cliente, await receber(rafael, externo)) == (200, {"tipo": "mentor"})
    await gravar_login_google(pool, google)
    assert await pessoa(con, acesso) == ("mentor", NOME, True)
    # Também na primeira entrada pelo Google, sem vínculo anterior. A foto continua a acompanhar.
    await con.execute("delete from oauth_accounts")
    await gravar_login_google(pool, LoginGoogle("sub-1", HELENA, "Outro Nome", "https://exemplo.com/2.png"))
    assert await pessoa(con, acesso) == ("mentor", NOME, True)
    assert await con.fetchval("select avatar_url from users where id = $1", usuario_id) == "https://exemplo.com/2.png"


async def test_nome_e_obrigatorio_e_o_convite_continua_valendo(
    rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo
) -> None:
    cliente, _ = helena
    token = await receber(rafael, externo)
    informe = (400, {"erro": "Informe seu nome, com até 120 caracteres."})
    assert await post(cliente, "/api/convites/aceitar", {"token": token}) == informe
    for nome in (" \u2003", "a" * 121):
        assert await aceitar(cliente, token, nome) == informe
    assert await aceitar(cliente, token, "a" * 120) == (200, {"tipo": "mentor"})


@pytest.mark.parametrize(
    "corpo",
    [{}, None, {"token": 1}, {"token": "a\ud800"}, {"token": "x", "nome": "a\ud800"}, {"token": "x", "nome": "a\0"}],
)
async def test_corpo_invalido_responde_400(corpo: Any, helena: tuple[Cliente, Acesso]) -> None:
    assert await post(helena[0], "/api/convites/aceitar", corpo) == (400, {"erro": "Pedido inválido."})


async def test_consultar_e_aceitar_exigem_sessao_e_origem_e_nao_existem_sem_login(
    helena: tuple[Cliente, Acesso], subir: Subir
) -> None:
    sem_login = Cliente(await subir(AUTH_DESATIVADA="1"))
    de_fora = Cliente(helena[0].http, origem="https://sub.exemplo.com")
    for chamar in (consultar, aceitar):
        assert await chamar(Cliente(helena[0].http), "x") == (401, {"erro": "Entre para continuar."})
        assert await chamar(de_fora, "x") == (403, {"erro": "Origem não permitida."})
        assert (await chamar(sem_login, "x"))[0] == 404


# Envio


async def test_email_leva_o_link_e_nao_cita_quem_convidou(rafael: Cliente, externo: Externo, con: Con) -> None:
    status, convite = await convidar(rafael)
    (pedido,) = externo.pedidos
    assert (str(pedido.url), pedido.headers["authorization"]) == (
        "https://api.resend.com/emails",
        f"Bearer {ENV['RESEND_API_KEY']}",
    )
    token = token_enviado(externo)
    link = f"{ORIGEM}/convite#{token}"
    abertura = "Você recebeu um convite para atuar na mentoria da Jornada Hard, do CriarCE."
    aviso = (
        "O convite vale por 7 dias e funciona uma vez, com este endereço de e-mail. "
        "Se você não esperava este convite, ignore esta mensagem."
    )
    assert externo.email == {
        "from": "CriarCE <onboarding@resend.dev>",
        "to": HELENA,
        "subject": "Convite para a Jornada Hard, do CriarCE",
        "text": f"{abertura}\n\n{link}\n\n{aviso}",
        "html": f'<p>{abertura}</p><p><a href="{link}">{link}</a></p><p>{aviso}</p>',
    }
    assert "rafael" not in str(externo.email).lower()

    (linha,) = await con.fetch("select * from convites")
    assert linha["token_hash"] == hash_token(token) and token not in str(convite)
    assert (status, convite) == (
        201,
        {
            "id": str(linha["id"]),
            "email": HELENA,
            "situacao": "pendente",
            "criadoEm": convite["criadoEm"],
            "validoAte": convite["validoAte"],
            "encerradoEm": None,
        },
    )
    criado, valido = (datetime.fromisoformat(convite[c]) for c in ("criadoEm", "validoAte"))
    assert (criado, valido - criado) == (linha["criado_em"], timedelta(days=7))


async def test_falha_no_envio_deixa_nao_enviado_e_o_reenvio_e_imediato(
    rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo
) -> None:
    externo.respostas = [httpx.Response(500, json={}), httpx.ConnectError(f"falhou {HELENA}")]
    status, convite = await convidar(rafael)
    assert (status, convite["situacao"]) == (201, "nao-enviado")
    reenviar = f"{CONVITES}/{convite['id']}/reenviar"
    assert (await post(rafael, reenviar))[1]["situacao"] == "nao-enviado"
    status, reenviado = await post(rafael, reenviar)
    assert (status, reenviado["situacao"], reenviado["id"]) == (200, "pendente", convite["id"])
    # O terceiro saiu: volta a valer a espera de um minuto.
    assert (await post(rafael, reenviar))[0] == 429
    assert await aceitar(helena[0], token_enviado(externo)) == (200, {"tipo": "mentor"})


async def test_falhas_seguidas_param_no_limite_por_hora(rafael: Cliente, externo: Externo) -> None:
    externo.respostas = [httpx.Response(500, json={}) for _ in range(5)]
    assert [(await convidar(rafael))[0] for _ in range(6)] == [201, 200, 200, 200, 200, 429]
    assert len(externo.pedidos) == 5


async def test_repetir_o_convite_dentro_de_um_minuto_nao_envia_e_depois_renova_a_mesma_linha(
    rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo, con: Con
) -> None:
    status, convite = await convidar(rafael)
    primeiro = token_enviado(externo)
    assert (status, await convidar(rafael)) == (201, (200, convite))
    assert len(externo.pedidos) == 1

    # Vencido também: a linha é a mesma, com token e validade novos.
    await passar(con, "8 days")
    status, renovado = await convidar(rafael)
    assert (status, renovado["id"], renovado["situacao"]) == (200, convite["id"], "pendente")
    segundo = token_enviado(externo)
    assert segundo != primeiro and len(externo.pedidos) == 2
    assert await consultar(helena[0], primeiro) == (200, {"situacao": "indisponivel"})
    assert (await consultar(helena[0], segundo))[1]["situacao"] == "valido"


async def test_clique_duplo_durante_um_envio_lento_mantem_o_primeiro_link(pool: Pool, con: Con) -> None:
    autor = await con.fetchval("insert into users (email) values ('rafael@exemplo.com') returning id")

    async def reservar() -> str | None:
        async with conexao(pool) as c, c.transaction():
            return (await reservar_convite(c, "mentor", HELENA, autor))[1]

    # Os dois pedidos chegam juntos, e o envio do primeiro ainda não terminou.
    tokens = await asyncio.gather(reservar(), reservar())
    (token,) = [t for t in tokens if t]
    linha = await con.fetchrow("select id, token_hash from convites")
    assert linha and linha["token_hash"] == hash_token(token)
    assert (await marcar_envio(pool, linha["id"], True)).situacao == "pendente"
    assert (await marcar_envio(pool, linha["id"], False)).situacao == "nao-enviado"


async def test_reenvio_e_outra_linha_do_mesmo_endereco_dividem_o_limite_de_um_por_minuto(
    rafael: Cliente, externo: Externo, con: Con
) -> None:
    async def recusado(url: str, corpo: Any = None) -> None:
        r = await rafael.gravar("POST", url, corpo, None)
        assert (r.status_code, r.json()) == (429, {"erro": LIMITE})
        assert 1 <= int(r.headers["retry-after"]) <= 60

    _, convite = await convidar(rafael)
    await recusado(f"{CONVITES}/{convite['id']}/reenviar")
    await post(rafael, f"{CONVITES}/{convite['id']}/cancelar")
    await recusado(CONVITES, {"email": HELENA})
    assert len(externo.pedidos) == 1
    # Outro endereço não espera.
    assert (await convidar(rafael, "bia@exemplo.com"))[0] == 201


async def test_sexto_envio_na_hora_responde_429_somando_as_linhas_do_endereco(
    rafael: Cliente, externo: Externo, con: Con
) -> None:
    _, convite = await convidar(rafael)
    await passar(con, "2 minutes")
    await post(rafael, f"{CONVITES}/{convite['id']}/cancelar")
    for _ in range(4):
        assert (await convidar(rafael))[0] in (200, 201)
        await passar(con, "2 minutes")
    assert await con.fetch("select envios from convites order by envios") == [(1,), (4,)]
    r = await rafael.gravar("POST", CONVITES, {"email": HELENA}, None)
    assert (r.status_code, r.json(), len(externo.pedidos)) == (429, {"erro": LIMITE}, 5)
    # A janela começou há dez minutos.
    assert 49 * 60 <= int(r.headers["retry-after"]) <= 50 * 60
    await passar(con, "50 minutes")
    assert (await convidar(rafael))[0] == 200


async def test_limpeza_apaga_o_email_e_mantem_a_linha(
    rafael: Cliente, entrar: Entrar, externo: Externo, con: Con
) -> None:
    ids = {}
    for nome in ("vencido", "cancelado", "aceito"):
        ids[nome] = (await convidar(rafael, f"{nome}@exemplo.com"))[1]["id"]
    await aceitar((await entrar("aceito@exemplo.com"))[0], token_enviado(externo))
    await post(rafael, f"{CONVITES}/{ids['cancelado']}/cancelar")

    async def emails() -> dict[str, str | None]:
        return {str(c["id"]): c["email"] for c in await con.fetch("select id, email from convites")}

    # Cancelado há 90 dias; o outro venceu há 83.
    await passar(con, "90 days")
    await convidar(rafael, "bia@exemplo.com")
    guardados = await emails()
    assert [guardados[ids[n]] for n in ids] == ["vencido@exemplo.com", None, "aceito@exemplo.com"]

    await passar(con, "7 days")
    status, novo = await convidar(rafael, "vencido@exemplo.com")
    assert (status, len(await emails())) == (201, 5)
    linha = await con.fetchrow("select email, cancelado_em = expira_em from convites where id = $1", ids["vencido"])
    assert linha and tuple(linha) == (None, True) and novo["id"] != ids["vencido"]
    r = await rafael.http.get(CONVITES, headers=rafael.headers)
    lidos = {c["id"]: (c["email"], c["situacao"], c["encerradoEm"] is None) for c in r.json()["convites"]}
    assert (lidos[ids["vencido"]], lidos[ids["cancelado"]]) == ((None, "vencido", True), (None, "cancelado", False))
    r = await post(rafael, f"{CONVITES}/{ids['vencido']}/reenviar")
    assert (r[0], r[1]["motivo"]) == (409, "convite_cancelado")


async def test_so_uma_limpeza_por_vez_e_a_outra_segue_sem_esperar(rafael: Cliente, con: Con) -> None:
    id_ = (await convidar(rafael))[1]["id"]
    await passar(con, "98 days")
    async with con.transaction():
        await con.execute("select pg_advisory_xact_lock(hashtext('convites:limpeza'))")
        assert (await asyncio.wait_for(convidar(rafael, "bia@exemplo.com"), 10))[0] == 201
        assert await con.fetchval("select email from convites where id = $1", id_) == HELENA
    assert (await convidar(rafael, "caio@exemplo.com"))[0] == 201
    assert await con.fetchval("select email from convites where id = $1", id_) is None


@pytest.mark.parametrize("primeiro", ["aceite", "reenvio"])
async def test_aceite_e_reenvio_simultaneos_terminam_em_um_dos_dois(
    primeiro: str, rafael: Cliente, helena: tuple[Cliente, Acesso], externo: Externo, con: Con, pool: Pool
) -> None:
    cliente, acesso = helena
    token = await receber(rafael, externo)
    await passar(con, "1 minute")
    id_ = await con.fetchval("select id from convites")
    pedidos = [aceitar(cliente, token), post(rafael, f"{CONVITES}/{id_}/reenviar")]
    if primeiro == "reenvio":
        pedidos.reverse()
    um, outro = await em_fila(con, pool, lambda: con.execute("select from convites for update"), *pedidos)
    if primeiro == "aceite":
        assert (um, outro[0], outro[1]["motivo"]) == ((200, {"tipo": "mentor"}), 409, "convite_aceito")
        assert await pessoa(con, acesso) == ("mentor", NOME, True) and len(externo.pedidos) == 1
        return
    assert (um[0], outro) == (200, (409, {"erro": INDISPONIVEL, "motivo": "indisponivel"}))
    assert await pessoa(con, acesso) == ("startup", None, True)
    assert await aceitar(cliente, token_enviado(externo)) == (200, {"tipo": "mentor"})


async def test_o_envio_nao_segura_conexao_do_banco(rafael: Cliente, monkeypatch: pytest.MonkeyPatch) -> None:
    do_app: Pool = app_de(rafael).state.pool
    emprestadas = []

    async def enviar(*_: Any) -> bool:
        emprestadas.append(do_app.get_size() - do_app.get_idle_size())
        return True

    monkeypatch.setattr("criarce.convites.rotas.enviar_email", enviar)
    assert (await convidar(rafael))[0] == 201
    assert emprestadas == [0] and do_app.get_size() > 0


async def test_auditoria_guarda_so_ids_na_conta_de_quem_age_e_o_log_nao_tem_email_nem_token(
    rafael: Cliente,
    helena: tuple[Cliente, Acesso],
    externo: Externo,
    con: Con,
    chaves: Chaves,
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG)
    externo.respostas = [httpx.Response(403, json={"name": "validation_error", "message": f"só para {HELENA}"})]
    _, convite = await convidar(rafael)
    tokens = [token_enviado(externo)]
    await post(rafael, f"{CONVITES}/{convite['id']}/reenviar")
    await convidar(rafael)
    tokens.append(token_enviado(externo))
    await consultar(helena[0], tokens[0])
    await aceitar(helena[0], tokens[1])
    _, outro = await convidar(rafael, "bia@exemplo.com")
    tokens.append(token_enviado(externo))
    # A repetição não deixa outra linha.
    for _ in range(2):
        await post(rafael, f"{CONVITES}/{outro['id']}/cancelar")

    adm = account_hash(chaves, str(await con.fetchval("select id from users where tipo = 'criarce'")))
    mentora = account_hash(chaves, str(helena[1].usuario_id))
    linhas = await tabela(con, "audit.agent_action_log")
    assert [(a["account_hash"], a["action_name"], a["outcome"], a["metadata"]) for a in linhas] == [
        (adm, "convite.criar", "executed", {"convite": convite["id"]}),
        (adm, "convite.reenviar", "executed", {"convite": convite["id"]}),
        (mentora, "convite.aceitar", "executed", {"convite": convite["id"]}),
        (adm, "convite.criar", "executed", {"convite": outro["id"]}),
        (adm, "convite.cancelar", "executed", {"convite": outro["id"]}),
    ]
    assert "O Resend recusou o envio do e-mail" in caplog.text
    sigilosos = [HELENA, "bia@exemplo.com", "rafael@exemplo.com", NOME, *tokens, *map(hash_token, tokens)]
    assert [s for s in sigilosos if s in caplog.text] == []
