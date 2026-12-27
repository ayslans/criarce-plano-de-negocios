"""Rotas `/api/equipe`: ler, criar, convidar colegas, sair, passar a representação e desfazer."""

import asyncio
import logging
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg
import httpx
import pytest
from conftest import (
    Cliente,
    Con,
    Entrar,
    Externo,
    Subir,
    app_de,
    em_fila,
    entrar_na_equipe,
    formar_equipe,
    tabela,
    token_enviado,
)

from criarce.banco import Pool, url_do_app
from criarce.equipes import passagem
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import sujeito_da_equipe, travar_pessoas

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
    documentos = [{"id": plano["id"], "nome": "Sensor \ud800", "tipo": "plano"}]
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
        "emailConfigurado": True,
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


# Colegas

CONVITES = "/api/equipe/convites"
SO_REPRESENTANTE = (403, {"erro": "Só a pessoa representante pode fazer isso."})
INDISPONIVEL = "Este convite não está mais disponível. Peça um novo a quem convidou você."
EM_EQUIPE = "Você já participa de uma equipe. Saia dela para aceitar este convite."
OUTRO_USO = "Esta conta já é usada de outra forma. Entre com outro e-mail e peça um novo convite."
OUTRO_EMAIL = "Este convite é de outro e-mail. Para aceitar, entre com o e-mail que recebeu o convite."
LIMITE = {
    "erro": "A equipe já tem dez convites pendentes. Cancele um deles para convidar outra pessoa.",
    "motivo": "limite_de_convites",
}
JA_PARTICIPA = (409, {"erro": "Esta pessoa já participa da equipe.", "motivo": "ja_participa"})
PASSE = (
    409,
    {"erro": "Para sair, passe antes a representação a um colega.", "motivo": "passe_a_representacao"},
)
DESFACA = (
    409,
    {
        "erro": 'Você é a única pessoa da equipe. Para encerrá-la, use "Desfazer equipe".',
        "motivo": "desfaca_a_equipe",
    },
)
COM_COLEGAS = (
    409,
    {
        "erro": "Para desfazer a equipe, encerre antes a participação dos colegas.",
        "motivo": "equipe_com_colegas",
    },
)
ENVIOS = {"erro": "A equipe enviou muitos convites na última hora. Aguarde para enviar outro."}
SAIU = (409, {"erro": "Esta pessoa não participa mais da equipe.", "motivo": "pessoa_saiu"})
ACEITO = (200, {"tipo": "equipe"})
ID = UUID(int=1)


async def post(cliente: Cliente, url: str, corpo: Any = None) -> tuple[int, Any]:
    r = await cliente.gravar("POST", url, corpo, None)
    assert r.headers["cache-control"] == "no-store"
    return r.status_code, r.json() if r.content else None


async def convidar(quem: Pessoa, email: str = "bia@exemplo.com") -> tuple[int, Any]:
    return await post(quem[0], CONVITES, {"email": email})


async def receber(quem: Pessoa, externo: Externo, email: str = "bia@exemplo.com") -> str:
    assert (await convidar(quem, email))[0] in (200, 201)
    return token_enviado(externo)


async def consultar(quem: Pessoa, token: str) -> tuple[int, Any]:
    return await post(quem[0], "/api/convites/consultar", {"token": token})


async def aceitar(quem: Pessoa, token: str) -> tuple[int, Any]:
    return await post(quem[0], "/api/convites/aceitar", {"token": token})


async def equipe_de(quem: Pessoa) -> Any:
    return (await ler(quem[0]))[1]["equipe"]


# Nome de cada documento que a pessoa vê, na equipe ou na própria conta.
async def nomes(quem: Pessoa) -> list[str]:
    return sorted(d["nome"] for d in (await ler(quem[0]))[1]["documentos"])


async def id_de(quem: Pessoa, con: Con) -> str:
    return str(
        await con.fetchval(
            "select id from equipe_pessoas where usuario_id = $1 order by entrada_em desc limit 1", quem[1].usuario_id
        )
    )


# A última em que a pessoa entrou, mesmo que já tenha saído.
async def ultima_equipe(quem: Pessoa, con: Con) -> str:
    return str(
        await con.fetchval(
            "select equipe_id from equipe_pessoas where usuario_id = $1 order by entrada_em desc limit 1",
            quem[1].usuario_id,
        )
    )


async def deixar(quem: Pessoa, acao: str, equipe: str) -> tuple[int, Any]:
    return await post(quem[0], f"/api/equipe/{acao}", {"equipe": equipe})


async def agir(quem: Pessoa, acao: str, participacao: str) -> tuple[int, Any]:
    return await post(quem[0], f"/api/equipe/pessoas/{participacao}/{acao}")


async def passar(con: Con, intervalo: str) -> None:
    datas = ("criado_em", "expira_em", "enviado_em", "janela_em")
    await con.execute(f"update convites set {', '.join(f"{d} = {d} - interval '{intervalo}'" for d in datas)}")


async def atos(con: Con) -> list[dict[str, Any]]:
    return [a for a in await tabela(con, "audit.agent_action_log") if a["action_name"].startswith("equipe.")]


@pytest.fixture
async def caio(entrar: Entrar) -> Pessoa:
    cliente, acesso, _ = await entrar("caio@exemplo.com")
    perfil = {**PERFIL, "nome": "Davi Lima", "startup": "Duna Azul", "papel": "Produto"}
    assert (await cliente.gravar("PUT", "/api/jornada", {"perfil": perfil, "trilha": "ideacao"}, None)).is_success
    return cliente, acesso


# Ana representa, Bia aceitou o convite, e cada uma trouxe um documento.
@pytest.fixture
async def dupla(ana: Pessoa, bia: Pessoa, externo: Externo) -> tuple[Pessoa, Pessoa]:
    for (cliente, _), nome in ((ana, "Da Ana"), (bia, "Da Bia")):
        assert (await cliente.criar({"nome": nome})).status_code == 201
    assert (await criar(ana[0]))[0] == 201
    assert await aceitar(bia, await receber(ana, externo)) == ACEITO
    return ana, bia


async def test_duas_pessoas_formam_a_equipe_com_os_documentos_das_duas(
    ana: Pessoa, caio: Pessoa, externo: Externo, con: Con
) -> None:
    for (cliente, _), nome in ((ana, "Da Ana"), (caio, "Do Davi")):
        await cliente.criar({"nome": nome})
    await criar(ana[0])
    codigo, convite = await convidar(ana, " \u00a0Caio@Exemplo.COM ")
    assert (codigo, convite["email"], convite["situacao"]) == (201, "caio@exemplo.com", "pendente")
    assert (await equipe_de(ana))["convites"] == [convite]
    token = token_enviado(externo)
    plano = (await caio[0].listar()).json()[0]
    assert await consultar(caio, token) == (
        200,
        {
            "situacao": "valido",
            "tipo": "equipe",
            "startup": "Maré Clara \ud800",
            "documentos": [{"id": plano["id"], "nome": "Do Davi", "tipo": "plano"}],
            "repetidos": [],
        },
    )
    assert await aceitar(caio, token) == ACEITO

    da_ana, do_caio = await equipe_de(ana), await equipe_de(caio)
    assert (da_ana["situacao"], do_caio["situacao"], do_caio["convites"]) == ("formada", "formada", None)
    assert (da_ana["emailConfigurado"], do_caio["emailConfigurado"]) == (True, True)
    assert [(p["nome"], p["funcao"], p["papel"]) for p in da_ana["pessoas"]] == [
        ("Caio Torres", "Coordenação", "representante"),
        ("Davi Lima", "Produto", "integrante"),
    ]
    assert [c["situacao"] for c in da_ana["convites"]] == ["aceito"]
    assert await nomes(ana) == await nomes(caio) == ["Da Ana", "Do Davi"]
    # A jornada da equipe não muda com a chegada, e a própria fica guardada.
    r = await caio[0].http.get("/api/jornada", headers=caio[0].headers)
    dados = {"startup": "Maré Clara \ud800", "cidade": "Fortaleza", "trilha": "tracao"}
    assert (r.json()["equipe"], r.json()["jornada"]["perfil"]["nome"]) == (dados, "Davi Lima")


async def escrever(quem: Pessoa, tipo: str, secao: str) -> None:
    lido = (await quem[0].http.get(f"/api/documentos/{tipo}", headers=quem[0].headers)).json()
    corpo = {"texto": quem[1].usuario_id.hex, "base": lido["versao"]}
    assert (await quem[0].gravar("PATCH", f"/api/documentos/{tipo}/secoes/{secao}", corpo)).status_code == 200


async def test_o_convite_diz_que_documentos_a_equipe_ja_tem(ana: Pessoa, bia: Pessoa, externo: Externo) -> None:
    await criar(ana[0])
    token = await receber(ana, externo)
    await escrever(bia, "requisitos", "objetivos")
    await escrever(bia, "levantamento", "contexto")
    requisitos = {"id": "requisitos", "nome": "Documento de Requisitos", "tipo": "requisitos"}
    levantamento = {"id": "levantamento", "nome": "Levantamento Técnico", "tipo": "levantamento"}
    lido = (await consultar(bia, token))[1]
    assert (lido["documentos"], lido["repetidos"]) == ([requisitos, levantamento], [])
    # A equipe cria um depois da consulta, e outro que a pessoa não tem não é citado.
    await escrever(ana, "requisitos", "tarefas")
    lido = (await consultar(bia, token))[1]
    assert (lido["documentos"], lido["repetidos"]) == ([requisitos, levantamento], ["requisitos"])

    assert await aceitar(bia, token) == ACEITO
    assert (await ler(ana[0]))[1]["documentos"] == [requisitos, levantamento]
    lido = (await consultar(bia, token))[1]
    assert (lido["documentos"], lido["repetidos"]) == ([], [])


async def test_um_documento_da_equipe_que_a_pessoa_nao_tem_nao_e_revelado(
    ana: Pessoa, bia: Pessoa, externo: Externo
) -> None:
    await criar(ana[0])
    await escrever(ana, "requisitos", "objetivos")
    lido = (await consultar(bia, await receber(ana, externo)))[1]
    assert (lido["documentos"], lido["repetidos"]) == ([], [])


async def test_o_email_nao_cita_a_startup_nem_quem_convidou(ana: Pessoa, externo: Externo) -> None:
    await criar(ana[0])
    token = await receber(ana, externo)
    texto = externo.email["text"]
    assert texto.startswith("Você recebeu um convite para participar da equipe de uma startup na Jornada Hard")
    assert (externo.email["subject"], token in texto) == ("Convite para a Jornada Hard, do CriarCE", True)
    assert not [s for s in ("Maré", "Caio", "ana@") if s in str(externo.email)]


async def test_consultar_so_mostra_a_startup_a_quem_foi_convidado_e_pode_aceitar(
    ana: Pessoa, bia: Pessoa, caio: Pessoa, externo: Externo, con: Con
) -> None:
    await criar(ana[0])
    token = await receber(ana, externo)
    assert await consultar(caio, token) == (200, {"situacao": "outro-email"})
    assert await aceitar(caio, token) == (409, {"erro": OUTRO_EMAIL, "motivo": "outro_email"})

    await criar(caio[0])
    outro = await receber(ana, externo, "caio@exemplo.com")
    assert await consultar(caio, outro) == (200, {"situacao": "recusado", "texto": EM_EQUIPE})
    assert await aceitar(caio, outro) == (409, {"erro": EM_EQUIPE, "motivo": "recusado"})

    for tipo in ("mentor", "criarce"):
        await con.execute("update users set tipo = $2 where id = $1", bia[1].usuario_id, tipo)
        assert await consultar(bia, token) == (200, {"situacao": "recusado", "texto": OUTRO_USO})
        assert await aceitar(bia, token) == (409, {"erro": OUTRO_USO, "motivo": "recusado"})
    assert await con.fetchval("select count(*) from equipe_pessoas") == 2
    assert await con.fetchval("select count(*) from convites where aceito_em is not null") == 0


async def test_aceite_repetido_da_o_mesmo_resultado_e_depois_da_saida_o_link_nao_vale(
    ana: Pessoa, bia: Pessoa, externo: Externo, con: Con
) -> None:
    await criar(ana[0])
    await bia[0].criar({"nome": "Da Bia"})
    token = await receber(ana, externo)
    assert [await aceitar(bia, token) for _ in range(2)] == [ACEITO] * 2
    assert (await consultar(bia, token))[1] == {
        "situacao": "valido",
        "tipo": "equipe",
        "startup": "Maré Clara \ud800",
        "documentos": [],
        "repetidos": [],
    }
    assert [a["action_name"] for a in await atos(con)] == ["equipe.criar", "equipe.entrar"]
    assert await nomes(bia) == ["Da Bia"]

    assert await deixar(bia, "sair", await ultima_equipe(bia, con)) == (204, None)
    assert await consultar(bia, token) == (200, {"situacao": "indisponivel"})
    assert await aceitar(bia, token) == (409, {"erro": INDISPONIVEL, "motivo": "indisponivel"})
    assert await equipe_de(bia) is None

    # Um convite novo, para a mesma equipe, vale.
    await passar(con, "1 minute")
    assert await aceitar(bia, await receber(ana, externo)) == ACEITO
    assert await nomes(ana) == ["Da Bia", "Da Bia"]


ROTAS = [
    CONVITES,
    *(f"{CONVITES}/{ID}/{acao}" for acao in ("reenviar", "cancelar")),
    *(f"/api/equipe/pessoas/{ID}/{acao}" for acao in ("encerrar", "representar")),
    "/api/equipe/sair",
    "/api/equipe/desfazer",
]


@pytest.mark.parametrize("url", ROTAS)
async def test_toda_rota_exige_sessao_de_startup_e_origem(url: str, ana: Pessoa, subir: Subir, con: Con) -> None:
    corpo = {"email": "bia@exemplo.com", "equipe": str(ID)}
    assert (await criar(ana[0]))[0] == 201
    assert (await post(Cliente(ana[0].http), url, corpo))[0] == 401
    assert (await post(Cliente(ana[0].http, origem="https://sub.exemplo.com"), url, corpo))[0] == 403
    assert (await post(Cliente(await subir(AUTH_DESATIVADA="1")), url, corpo))[0] == 404
    await con.execute("update users set tipo = 'mentor'")
    assert await post(ana[0], url, corpo) == (403, {"erro": "Sua conta não tem acesso a esta área."})
    await con.execute("update users set tipo = 'startup', acesso_encerrado_em = now()")
    assert await post(ana[0], url, corpo) == (403, {"erro": "Esta conta não está ativa."})
    assert await con.fetchval("select count(*) from equipe_pessoas where saida_em is null") == 1


async def test_acao_de_representante_pedida_por_outra_pessoa_ou_com_id_de_fora_recebe_o_mesmo_403(
    dupla: tuple[Pessoa, Pessoa], caio: Pessoa, externo: Externo, con: Con
) -> None:
    ana, bia = dupla
    await criar(caio[0])
    _, de_fora = await convidar(caio, "eva@exemplo.com")
    _, da_equipe = await convidar(ana, "davi@exemplo.com")
    enviados, antes = len(externo.pedidos), await con.fetch("select * from convites order by id")

    pedidos = [
        # Integrante, inclusive sobre si, e quem não tem equipe.
        await convidar(bia, "eva@exemplo.com"),
        *[await post(bia[0], f"{CONVITES}/{da_equipe['id']}/{a}") for a in ("reenviar", "cancelar")],
        *[await agir(bia, a, await id_de(bia, con)) for a in ("encerrar", "representar")],
        await agir(bia, "encerrar", await id_de(ana, con)),
        await deixar(bia, "desfazer", await ultima_equipe(bia, con)),
        # Representante, com o que é de outra equipe, não existe ou não é um id.
        *[
            await post(ana[0], f"{CONVITES}/{id_}/{a}")
            for id_ in (de_fora["id"], ID, "x")
            for a in ("reenviar", "cancelar")
        ],
        *[
            await agir(ana, a, id_)
            for id_ in (await id_de(caio, con), str(ID), "x")
            for a in ("encerrar", "representar")
        ],
    ]
    assert pedidos == [SO_REPRESENTANTE] * len(pedidos)
    assert await con.fetch("select * from convites order by id") == antes and len(externo.pedidos) == enviados
    assert await con.fetchval("select count(*) from equipe_pessoas where saida_em is null") == 3

    await deixar(bia, "sair", await ultima_equipe(bia, con))
    assert await convidar(bia, "eva@exemplo.com") == SO_REPRESENTANTE


async def test_convite_de_mentor_e_de_equipe_nao_se_misturam(ana: Pessoa, entrar: Entrar, con: Con) -> None:
    rafael, acesso, _ = await entrar("rafael@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    await criar(ana[0])
    adm = "/api/administracao/convites"
    _, de_mentor = await post(rafael, adm, {"email": "helena@exemplo.com"})
    _, de_equipe = await convidar(ana, "bia@exemplo.com")
    assert [c["id"] for c in (await equipe_de(ana))["convites"]] == [de_equipe["id"]]
    lidos = (await rafael.http.get(adm, headers=rafael.headers)).json()["convites"]
    assert [c["id"] for c in lidos] == [de_mentor["id"]]
    for acao in ("reenviar", "cancelar"):
        assert await post(ana[0], f"{CONVITES}/{de_mentor['id']}/{acao}") == SO_REPRESENTANTE
        assert (await post(rafael, f"{adm}/{de_equipe['id']}/{acao}"))[0] == 404
    # O mesmo endereço pode ter um convite de cada tipo.
    await passar(con, "1 minute")
    assert (await convidar(ana, "helena@exemplo.com"))[0] == 201
    assert await con.fetchval("select count(*) from convites where cancelado_em is null") == 3


async def test_convidar_nao_revela_conta_nem_outra_equipe_e_so_recusa_quem_ja_esta_nesta(
    dupla: tuple[Pessoa, Pessoa], caio: Pessoa, entrar: Entrar, con: Con
) -> None:
    ana, _ = dupla
    await criar(caio[0])
    _, mentora, _ = await entrar("helena@exemplo.com")
    await con.execute("update users set tipo = 'mentor' where id = $1", mentora.usuario_id)
    respostas = [await convidar(ana, f"{n}@exemplo.com") for n in ("caio", "helena", "ninguem")]
    assert [codigo for codigo, _ in respostas] == [201] * 3
    fixos = [{k: v for k, v in c.items() if k in ("situacao", "encerradoEm")} for _, c in respostas]
    assert fixos == [{"situacao": "pendente", "encerradoEm": None}] * 3

    # Uma conta antiga, gravada sem a normalização de hoje.
    await con.execute("update users set email = ' Bia@Exemplo.com' where email = 'bia@exemplo.com'")
    assert [await convidar(ana, e) for e in ("BIA@exemplo.com", "ana@exemplo.com")] == [JA_PARTICIPA] * 2


async def pendentes(con: Con, quantos: int) -> None:
    await con.execute(
        "insert into convites (email, tipo, equipe_id, token_hash, criado_por, expira_em, enviado_em)"
        " select 'p' || n || '@exemplo.com', 'equipe', e.equipe_id, 'h' || n, e.usuario_id, now() + interval '1 day',"
        " now() - interval '2 minutes' from generate_series(1, $1) n, equipe_pessoas e",
        quantos,
    )


async def test_o_decimo_primeiro_convite_e_recusado_e_vencido_ou_cancelado_nao_conta(ana: Pessoa, con: Con) -> None:
    await criar(ana[0])
    await pendentes(con, 11)
    await con.execute("update convites set expira_em = now() where email = 'p1@exemplo.com'")
    # Repetir um dos dez não soma, e os vencidos só voltam quando há lugar.
    assert (await convidar(ana, "p2@exemplo.com"))[0] == 200
    vencido = await con.fetchval("select id from convites where email = 'p1@exemplo.com'")
    recusas = [
        await convidar(ana, "novo@exemplo.com"),
        await convidar(ana, "p1@exemplo.com"),
        await post(ana[0], f"{CONVITES}/{vencido}/reenviar"),
    ]
    assert recusas == [(409, LIMITE)] * 3
    id_ = await con.fetchval("select id from convites where email = 'p3@exemplo.com'")
    assert (await post(ana[0], f"{CONVITES}/{id_}/cancelar"))[0] == 200
    assert (await convidar(ana, "novo@exemplo.com"))[0] == 201
    assert await convidar(ana, "outro@exemplo.com") == (409, LIMITE)


async def test_dois_convites_simultaneos_nao_passam_de_dez(ana: Pessoa, con: Con, pool: Pool) -> None:
    await criar(ana[0])
    await pendentes(con, 9)
    pedidos = [convidar(ana, f"{n}@exemplo.com") for n in ("um", "dois")]
    respostas = await em_fila(con, pool, lambda: con.execute("select from equipes for update"), *pedidos)
    assert (respostas[0][0], respostas[1]) == (201, (409, LIMITE))
    assert await con.fetchval("select count(*) from convites") == 10


async def test_vinte_envios_por_hora_e_por_equipe_contam_todos_os_convites(
    dupla: tuple[Pessoa, Pessoa], caio: Pessoa, entrar: Entrar, externo: Externo, con: Con
) -> None:
    ana, _ = dupla
    await passar(con, "2 minutes")
    # Com o aceito da Bia, 17: convites novos, cancelados logo depois, e os mesmos convites, reenviados.
    for _ in range(4):
        for email in ("um@exemplo.com", "dois@exemplo.com"):
            _, convite = await convidar(ana, email)
            assert (await post(ana[0], f"{CONVITES}/{convite['id']}/cancelar"))[0] == 200
        for email in ("tres@exemplo.com", "quatro@exemplo.com"):
            assert (await convidar(ana, email))[0] in (200, 201)
        await passar(con, "2 minutes")
    assert [(await convidar(ana, f"{n}@exemplo.com"))[0] for n in ("cinco", "seis")] == [201] * 2
    externo.respostas = [httpx.Response(403, json={})]
    assert (await convidar(ana, "sete@exemplo.com"))[1]["situacao"] == "nao-enviado"

    antes, enviados = await con.fetch("select * from convites order by id"), len(externo.pedidos)
    pendente = await con.fetchval("select id from convites where email = 'tres@exemplo.com'")
    for url, corpo in (
        (CONVITES, {"email": "novo@exemplo.com"}),
        (CONVITES, {"email": "quatro@exemplo.com"}),
        (f"{CONVITES}/{pendente}/reenviar", None),
    ):
        r = await ana[0].gravar("POST", url, corpo, None)
        assert (r.status_code, r.json()) == (429, ENVIOS)
        # O primeiro dos vinte saiu há dez minutos.
        assert 49 * 60 <= int(r.headers["retry-after"]) <= 50 * 60
    # Repetir um convite no mesmo minuto não envia nada.
    assert (await convidar(ana, "cinco@exemplo.com"))[0] == 200
    assert await con.fetch("select * from convites order by id") == antes and len(externo.pedidos) == enviados

    await criar(caio[0])
    assert (await convidar(caio, "novo@exemplo.com"))[0] == 201
    rafael, acesso, _ = await entrar("rafael@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    da_administracao = [
        (await post(rafael, "/api/administracao/convites", {"email": f"m{n}@exemplo.com"}))[0] for n in range(21)
    ]
    assert da_administracao == [201] * 21

    await passar(con, "50 minutes")
    assert (await convidar(ana, "outro@exemplo.com"))[0] == 201


async def test_dois_convites_simultaneos_nao_passam_de_vinte_envios(ana: Pessoa, con: Con, pool: Pool) -> None:
    await criar(ana[0])
    await convidar(ana)
    await con.execute("update convites set envios = 19")
    pedidos = [convidar(ana, f"{n}@exemplo.com") for n in ("um", "dois")]
    respostas = await em_fila(con, pool, lambda: con.execute("select from equipes for update"), *pedidos)
    assert (respostas[0][0], respostas[1]) == (201, (429, ENVIOS))


# A janela do endereço recomeça uma hora depois do primeiro envio, e o último ainda é recente.
async def test_envio_recente_conta_mesmo_com_a_janela_do_endereco_vencida(ana: Pessoa, con: Con) -> None:
    await criar(ana[0])
    await convidar(ana)
    await con.execute("update convites set envios = 20, janela_em = janela_em - interval '61 minutes'")
    assert await convidar(ana, "novo@exemplo.com") == (429, ENVIOS)


@pytest.mark.parametrize("caminho", ["desfazer", "passar a representação e sair"])
async def test_o_limite_de_envios_acompanha_a_representante_na_equipe_nova(
    caminho: str, dupla: tuple[Pessoa, Pessoa], caio: Pessoa, con: Con
) -> None:
    ana, bia = dupla
    antiga = await ultima_equipe(ana, con)
    await passar(con, "10 minutes")
    await convidar(ana, "um@exemplo.com")
    await con.execute("update convites set envios = 19 where email = 'um@exemplo.com'")
    assert await convidar(ana, "novo@exemplo.com") == (429, ENVIOS)

    if caminho == "desfazer":
        await agir(ana, "encerrar", await id_de(bia, con))
        assert await deixar(ana, "desfazer", antiga) == (204, None)
    else:
        await agir(ana, "representar", await id_de(bia, con))
        # A equipe continua com os envios que fez, com outra representante.
        assert await convidar(bia, "novo@exemplo.com") == (429, ENVIOS)
        assert await deixar(ana, "sair", antiga) == (204, None)
    assert (await criar(ana[0]))[0] == 201
    r = await ana[0].gravar("POST", CONVITES, {"email": "novo@exemplo.com"}, None)
    assert (r.status_code, r.json()) == (429, ENVIOS)
    # O primeiro dos vinte, da equipe anterior, saiu há dez minutos.
    assert 49 * 60 <= int(r.headers["retry-after"]) <= 50 * 60

    await criar(caio[0])
    assert (await convidar(caio, "novo@exemplo.com"))[0] == 201
    await passar(con, "50 minutes")
    assert (await convidar(ana, "outro@exemplo.com"))[0] == 201


async def test_repetir_reenviar_e_cancelar_seguem_as_regras_da_administracao(
    ana: Pessoa, bia: Pessoa, externo: Externo, con: Con
) -> None:
    await criar(ana[0])
    _, convite = await convidar(ana)
    primeiro = token_enviado(externo)
    assert await convidar(ana) == (200, convite) and len(externo.pedidos) == 1
    url = f"{CONVITES}/{convite['id']}"
    assert (await post(ana[0], f"{url}/reenviar"))[0] == 429
    await passar(con, "1 minute")
    codigo, renovado = await post(ana[0], f"{url}/reenviar")
    assert (codigo, renovado["id"], renovado["situacao"]) == (200, convite["id"], "pendente")
    assert await consultar(bia, primeiro) == (200, {"situacao": "indisponivel"})
    cancelado = await post(ana[0], f"{url}/cancelar")
    assert (cancelado[0], cancelado[1]["situacao"]) == (200, "cancelado")
    assert await post(ana[0], f"{url}/cancelar") == cancelado
    assert await consultar(bia, token_enviado(externo)) == (200, {"situacao": "indisponivel"})
    acoes = [a["action_name"] for a in await tabela(con, "audit.agent_action_log")]
    assert [a for a in acoes if a.startswith("convite.")] == ["convite.criar", "convite.reenviar", "convite.cancelar"]


async def test_sem_a_chave_do_resend_convidar_e_reenviar_explicam(ana: Pessoa, subir: Subir, con: Con) -> None:
    await criar(ana[0])
    _, convite = await convidar(ana)
    ana[0].http = await subir(RESEND_API_KEY="")
    recusa = {
        "erro": "O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso.",
        "motivo": "email_nao_configurado",
    }
    assert await convidar(ana, "novo@exemplo.com") == (409, recusa)
    assert await post(ana[0], f"{CONVITES}/{convite['id']}/reenviar") == (409, recusa)
    assert (await equipe_de(ana))["emailConfigurado"] is False
    assert (await criar(ana[0]))[1]["emailConfigurado"] is False


async def test_quem_e_encerrado_perde_o_acesso_no_pedido_seguinte_e_volta_ao_que_trouxe(
    dupla: tuple[Pessoa, Pessoa], con: Con
) -> None:
    ana, bia = dupla
    planos = {d["nome"]: d["id"] for d in (await ler(bia[0]))[1]["documentos"]}
    aberto = await bia[0].abrir(planos["Da Ana"])
    trazido = await bia[0].abrir(planos["Da Bia"])
    na_equipe = await ana[0].salvar(planos["Da Bia"], "capa", {"empresa": "Na equipe"})
    id_ = await id_de(bia, con)

    codigo, equipe = await agir(ana, "encerrar", id_)
    assert (codigo, equipe) == (200, await equipe_de(ana))
    assert (equipe["situacao"], len(equipe["pessoas"]), equipe["emailConfigurado"]) == ("em-formacao", 1, True)

    # A mesma sessão, já na conta pessoal.
    documento = {"id": planos["Da Bia"], "nome": "Da Bia", "tipo": "plano"}
    assert await ler(bia[0]) == (200, {"equipe": None, "documentos": [documento]})
    assert (await bia[0].abrir(planos["Da Bia"])).json() == trazido.json()
    assert (await bia[0].abrir(planos["Da Ana"])).status_code == 404
    r = await bia[0].salvar(planos["Da Ana"], "capa", {"empresa": "X"}, base=aberto.headers["plano-versao"])
    assert (r.status_code, r.json()["motivo"]) == (409, "fora_da_equipe")
    # O documento fica com a equipe, como ela o deixou.
    assert (await ana[0].abrir(planos["Da Bia"])).json() == na_equipe.json()

    assert await agir(ana, "encerrar", id_) == (200, equipe)
    assert [a["action_name"] for a in await atos(con)] == ["equipe.criar", "equipe.entrar", "equipe.encerrar"]


async def test_a_representante_passa_a_funcao_e_so_entao_sai(dupla: tuple[Pessoa, Pessoa], con: Con) -> None:
    ana, bia = dupla
    da_ana, da_bia = await id_de(ana, con), await id_de(bia, con)
    assert [await deixar(ana, "sair", await ultima_equipe(ana, con)), await agir(ana, "encerrar", da_ana)] == [
        PASSE
    ] * 2
    # A própria função não muda nada.
    assert (await agir(ana, "representar", da_ana))[1]["representante"] is True

    codigo, equipe = await agir(ana, "representar", da_bia)
    assert (codigo, equipe["representante"], equipe["convites"]) == (200, False, None)
    assert [(p["id"], p["papel"]) for p in equipe["pessoas"]] == [(da_ana, "integrante"), (da_bia, "representante")]
    # A resposta se perdeu, e o pedido se repete por quem já não representa.
    assert await agir(ana, "representar", da_bia) == (200, equipe)
    assert await agir(ana, "representar", da_ana) == SO_REPRESENTANTE
    assert await convidar(ana, "eva@exemplo.com") == SO_REPRESENTANTE
    assert (await convidar(bia, "eva@exemplo.com"))[0] == 201

    assert [await deixar(ana, "sair", await ultima_equipe(ana, con)) for _ in range(2)] == [(204, None)] * 2
    assert (await nomes(ana), await nomes(bia)) == (["Da Ana"], ["Da Ana", "Da Bia"])
    assert [await deixar(bia, "sair", await ultima_equipe(bia, con)), await agir(bia, "encerrar", da_bia)] == [
        DESFACA
    ] * 2
    assert await agir(bia, "representar", da_ana) == SAIU
    nomes_dos_atos = [a["action_name"] for a in await atos(con)]
    assert nomes_dos_atos == ["equipe.criar", "equipe.entrar", "equipe.representar", "equipe.sair"]


@pytest.mark.parametrize("acao", ["sair", "desfazer"])
async def test_aba_antiga_nao_tira_a_pessoa_da_equipe_atual(
    acao: str, dupla: tuple[Pessoa, Pessoa], caio: Pessoa, externo: Externo, con: Con
) -> None:
    ana, bia = dupla
    antiga = await ultima_equipe(ana, con)
    if acao == "sair":
        quem = bia
        assert await deixar(bia, "sair", antiga) == (204, None)
        await criar(caio[0])
        await passar(con, "1 minute")
        assert await aceitar(bia, await receber(caio, externo)) == ACEITO
    else:
        quem = ana
        await agir(ana, "encerrar", await id_de(bia, con))
        assert await deixar(ana, "desfazer", antiga) == (204, None)
        assert (await criar(ana[0]))[0] == 201
    antes = await ler(quem[0]), await atos(con), await con.fetch("select * from equipe_pessoas order by id")

    assert [await deixar(quem, acao, id_) for id_ in (antiga, str(ID))] == [(204, None)] * 2
    assert (await ler(quem[0]), await atos(con), await con.fetch("select * from equipe_pessoas order by id")) == antes
    assert await deixar(quem, acao, await ultima_equipe(quem, con)) == (204, None)
    assert await equipe_de(quem) is None


@pytest.mark.parametrize("acao", ["sair", "desfazer"])
async def test_sem_o_id_da_equipe_o_pedido_e_invalido(acao: str, ana: Pessoa) -> None:
    await criar(ana[0])
    for corpo in (None, {}, {"equipe": None}, {"equipe": "x"}, [str(ID)]):
        assert await post(ana[0], f"/api/equipe/{acao}", corpo) == (400, {"erro": "Pedido inválido."})
    assert await equipe_de(ana)


async def test_desfazer_so_sem_colegas_devolve_o_mais_recente_e_cancela_os_convites(
    dupla: tuple[Pessoa, Pessoa], externo: Externo, con: Con
) -> None:
    ana, bia = dupla
    assert await deixar(ana, "desfazer", await ultima_equipe(ana, con)) == COM_COLEGAS
    planos = {d["nome"]: d["id"] for d in (await ler(ana[0]))[1]["documentos"]}
    editado = await ana[0].salvar(planos["Da Ana"], "capa", {"empresa": "Mais recente"})
    await agir(ana, "encerrar", await id_de(bia, con))
    token = await receber(ana, externo, "caio@exemplo.com")

    assert [await deixar(ana, "desfazer", await ultima_equipe(ana, con)) for _ in range(2)] == [(204, None)] * 2
    assert await equipe_de(ana) is None
    # O nome do documento acompanha a empresa da capa.
    assert (await nomes(ana), await nomes(bia)) == (["Da Bia", "Mais recente"], ["Da Bia"])
    assert (await ana[0].abrir(planos["Da Ana"])).json()["capa"] == editado.json()["capa"]
    assert await con.fetchval("select cancelado_em is not null from convites where email = 'caio@exemplo.com'")
    assert (await consultar(bia, token))[1] == {"situacao": "indisponivel"}
    # A versão gravada tem como autora a sessão de quem desfez.
    autores = await con.fetch("select created_by_actor from entities.entity_versions order by created_at desc limit 1")
    assert [a["created_by_actor"] for a in autores] == [ana[1].sessao_hash]
    assert [a["action_name"] for a in await atos(con)].count("equipe.desfazer") == 1


async def test_auditoria_fica_na_conta_da_equipe_so_com_ids_e_o_log_nao_leva_dados(
    dupla: tuple[Pessoa, Pessoa], externo: Externo, con: Con, chaves: Chaves, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    ana, bia = dupla
    da_ana, da_bia = await id_de(ana, con), await id_de(bia, con)
    equipe_id = (await equipe_de(ana))["id"]
    externo.respostas = [httpx.Response(403, json={"name": "validation_error", "message": "eva@exemplo.com"})]
    assert (await convidar(ana, "eva@exemplo.com"))[1]["situacao"] == "nao-enviado"
    token = token_enviado(externo)
    await agir(ana, "representar", da_bia)
    await agir(bia, "encerrar", da_ana)
    await deixar(bia, "desfazer", await ultima_equipe(bia, con))

    aceito = str(await con.fetchval("select id from convites where aceito_em is not null"))
    linhas = await atos(con)
    assert {a["account_hash"] for a in linhas} == {account_hash(chaves, sujeito_da_equipe(UUID(equipe_id)))}
    assert [(a["action_name"], a["metadata"]) for a in linhas] == [
        ("equipe.criar", {"equipe": equipe_id, "participacao": da_ana}),
        ("equipe.entrar", {"equipe": equipe_id, "participacao": da_bia, "convite": aceito}),
        ("equipe.representar", {"equipe": equipe_id, "participacao": da_bia}),
        ("equipe.encerrar", {"equipe": equipe_id, "participacao": da_ana}),
        ("equipe.desfazer", {"equipe": equipe_id}),
    ]
    assert not [s for s in ("eva@", "bia@", "ana@", "Maré", "Caio Torres", "Da Bia", token) if s in caplog.text]


async def test_cada_acao_usa_uma_conexao_por_vez(
    ana: Pessoa, bia: Pessoa, externo: Externo, con: Con, url_app: str, pasta_de_chaves: Path
) -> None:
    await criar(ana[0])
    app = app_de(ana[0])
    async with (
        asyncio.timeout(30),
        asyncpg.create_pool(url_do_app(url_app, pasta_de_chaves), min_size=0, max_size=1) as um,
    ):
        do_app, app.state.pool = app.state.pool, um
        token = await receber(ana, externo)
        assert (await consultar(bia, token))[1]["situacao"] == "valido"
        assert await aceitar(bia, token) == ACEITO
        assert (await agir(ana, "representar", await id_de(bia, con)))[0] == 200
        assert (await agir(bia, "representar", await id_de(ana, con)))[0] == 200
        assert (await deixar(bia, "sair", await ultima_equipe(bia, con)))[0] == 204
        assert (await agir(ana, "encerrar", await id_de(bia, con)))[0] == 200
        assert (await deixar(ana, "desfazer", await ultima_equipe(ana, con)))[0] == 204
        app.state.pool = do_app


# Simultâneos: conexões reais, e a ordem vem da fila da trava.


@pytest.fixture
async def convidada(ana: Pessoa, bia: Pessoa, externo: Externo) -> tuple[Pessoa, Pessoa, str]:
    for (cliente, _), nome in ((ana, "Da Ana"), (bia, "Da Bia")):
        await cliente.criar({"nome": nome})
    await criar(ana[0])
    return ana, bia, await receber(ana, externo)


@pytest.mark.parametrize("primeiro", ["aceite", "desfazer"])
async def test_aceite_e_desfazer_terminam_em_um_dos_dois_estados_completos(
    primeiro: str, convidada: tuple[Pessoa, Pessoa, str], con: Con, pool: Pool
) -> None:
    ana, bia, token = convidada
    pedidos = [aceitar(bia, token), deixar(ana, "desfazer", await ultima_equipe(ana, con))]
    if primeiro == "desfazer":
        pedidos.reverse()
    respostas = await em_fila(con, pool, lambda: con.execute("select from equipes for update"), *pedidos)
    if primeiro == "aceite":
        assert respostas == [ACEITO, COM_COLEGAS]
        assert (await equipe_de(ana))["situacao"] == "formada"
        assert await nomes(ana) == await nomes(bia) == ["Da Ana", "Da Bia"]
        return
    assert respostas == [(204, None), (409, {"erro": INDISPONIVEL, "motivo": "indisponivel"})]
    assert [await equipe_de(ana), await equipe_de(bia)] == [None, None]
    assert (await nomes(ana), await nomes(bia)) == (["Da Ana"], ["Da Bia"])


@pytest.mark.parametrize("primeiro", ["aceite", "cancelar"])
async def test_aceite_e_cancelamento_do_convite_terminam_em_um_dos_dois(
    primeiro: str, convidada: tuple[Pessoa, Pessoa, str], con: Con, pool: Pool
) -> None:
    ana, bia, token = convidada
    id_ = await con.fetchval("select id from convites")
    pedidos = [aceitar(bia, token), post(ana[0], f"{CONVITES}/{id_}/cancelar")]
    if primeiro == "cancelar":
        pedidos.reverse()
    um, outro = await em_fila(con, pool, lambda: con.execute("select from equipes for update"), *pedidos)
    if primeiro == "aceite":
        assert (um, outro) == (ACEITO, (409, {"erro": "Este convite já foi aceito.", "motivo": "convite_aceito"}))
        assert await nomes(ana) == ["Da Ana", "Da Bia"]
        return
    assert (um[0], outro) == (200, (409, {"erro": INDISPONIVEL, "motivo": "indisponivel"}))
    assert (await equipe_de(bia), await nomes(bia), await nomes(ana)) == (None, ["Da Bia"], ["Da Ana"])


async def test_dois_aceites_do_mesmo_convite_deixam_uma_participacao(
    convidada: tuple[Pessoa, Pessoa, str], con: Con, pool: Pool
) -> None:
    ana, bia, token = convidada
    pedidos = [aceitar(bia, token) for _ in range(2)]
    assert await em_fila(con, pool, lambda: con.execute("select from equipes for update"), *pedidos) == [ACEITO] * 2
    assert await nomes(ana) == ["Da Ana", "Da Bia"]
    assert [a["action_name"] for a in await atos(con)] == ["equipe.criar", "equipe.entrar"]


async def test_aceites_da_mesma_pessoa_em_duas_equipes_levam_os_documentos_a_uma_so(
    convidada: tuple[Pessoa, Pessoa, str], caio: Pessoa, externo: Externo, con: Con, pool: Pool
) -> None:
    ana, bia, token = convidada
    await criar(caio[0])
    await passar(con, "1 minute")
    outro = await receber(caio, externo)
    # Cada aceite já segura a sua equipe e espera a pessoa.
    pedidos = [aceitar(bia, token), aceitar(bia, outro)]
    respostas = await em_fila(con, pool, lambda: travar_pessoas(con, [bia[1].usuario_id]), *pedidos)
    assert respostas == [ACEITO, (409, {"erro": EM_EQUIPE, "motivo": "recusado"})]
    assert (await nomes(ana), await nomes(caio)) == (["Da Ana", "Da Bia"], [])
    assert (await equipe_de(caio))["convites"][0]["situacao"] == "pendente"


@pytest.mark.parametrize("primeiro", ["encerrar", "sair"])
async def test_encerrar_e_sair_ao_mesmo_tempo_deixam_uma_saida(
    primeiro: str, dupla: tuple[Pessoa, Pessoa], con: Con, pool: Pool
) -> None:
    ana, bia = dupla
    pedidos = [agir(ana, "encerrar", await id_de(bia, con)), deixar(bia, "sair", await ultima_equipe(bia, con))]
    if primeiro == "sair":
        pedidos.reverse()
    respostas = await em_fila(con, pool, lambda: con.execute("select from equipes for update"), *pedidos)
    assert sorted(codigo for codigo, _ in respostas) == [200, 204]
    assert (await nomes(bia), await nomes(ana)) == (["Da Bia"], ["Da Ana", "Da Bia"])
    assert [a["action_name"] for a in await atos(con)][2:] == [f"equipe.{primeiro}"]


@pytest.mark.parametrize("primeiro", ["representar", "encerrar"])
async def test_representar_e_encerrar_a_mesma_pessoa_mantem_uma_representante(
    primeiro: str, dupla: tuple[Pessoa, Pessoa], con: Con, pool: Pool
) -> None:
    ana, bia = dupla
    id_ = await id_de(bia, con)
    pedidos = [agir(ana, acao, id_) for acao in ("representar", "encerrar")]
    if primeiro == "encerrar":
        pedidos.reverse()
    um, outro = await em_fila(con, pool, lambda: con.execute("select from equipes for update"), *pedidos)
    assert (um[0], outro) == (200, SO_REPRESENTANTE if primeiro == "representar" else SAIU)
    ativas = await con.fetch("select usuario_id from equipe_pessoas where saida_em is null and papel = 'representante'")
    assert [a["usuario_id"] for a in ativas] == [(bia if primeiro == "representar" else ana)[1].usuario_id]


@pytest.mark.parametrize("primeiro", ["saida", "gravacao"])
async def test_secao_gravada_durante_a_saida_nunca_cai_na_conta_pessoal(
    primeiro: str, dupla: tuple[Pessoa, Pessoa], con: Con, pool: Pool
) -> None:
    ana, bia = dupla
    id_ = next(d["id"] for d in (await ler(bia[0]))[1]["documentos"] if d["nome"] == "Da Bia")
    aberto = await bia[0].abrir(id_)
    pedidos = [
        deixar(bia, "sair", await ultima_equipe(bia, con)),
        bia[0].salvar(id_, "capa", {"empresa": "Da equipe"}, base=aberto.headers["plano-versao"]),
    ]
    if primeiro == "gravacao":
        pedidos.reverse()
    um, outro = await em_fila(con, pool, lambda: travar_pessoas(con, [bia[1].usuario_id]), *pedidos)
    saida, gravacao = (um, outro) if primeiro == "saida" else (outro, um)
    assert saida == (204, None)
    # Na conta pessoal, sempre o texto da entrada. Na equipe, o novo, só se foi gravado antes da saída.
    assert (await bia[0].abrir(id_)).json() == aberto.json()
    empresa = (await ana[0].abrir(id_)).json()["capa"]["empresa"]
    if primeiro == "gravacao":
        assert (gravacao.status_code, empresa) == (200, "Da equipe")
        return
    assert (gravacao.status_code, gravacao.json()["motivo"], empresa) == (409, "fora_da_equipe", "")


async def test_a_participacao_antiga_nao_alcanca_a_equipe_que_a_pessoa_deixou(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    equipe_id = await formar_equipe(con, pool, chaves, bia[1].usuario_id, ana[1].usuario_id)
    antiga = await id_de(ana, con)
    await deixar(ana, "sair", await ultima_equipe(ana, con))
    assert (await criar(ana[0]))[0] == 201
    assert [await agir(ana, a, antiga) for a in ("encerrar", "representar")] == [SO_REPRESENTANTE] * 2
    assert await con.fetchval(
        "select count(*) from equipe_pessoas where equipe_id = $1 and saida_em is null", equipe_id
    )
