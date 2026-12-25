"""Rotas `/api/administracao`: só a equipe do CriarCE."""

import uuid
from datetime import datetime
from typing import Any

import pytest
from conftest import Cliente, Con, Entrar, Externo, Subir, formar_equipe

from criarce.banco import Pool
from criarce.seguranca.chaves import Chaves

CONVITES = "/api/administracao/convites"
HELENA = "helena@exemplo.com"
ID = uuid.UUID(int=1)
ROTAS = [("GET", CONVITES), ("POST", CONVITES), *(("POST", f"{CONVITES}/{ID}/{a}") for a in ("reenviar", "cancelar"))]


async def pedir(cliente: Cliente, metodo: str, url: str, corpo: Any = None) -> tuple[int, Any]:
    r = await cliente.gravar(metodo, url, corpo, None)
    assert r.headers["cache-control"] == "no-store"
    return r.status_code, r.json()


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
