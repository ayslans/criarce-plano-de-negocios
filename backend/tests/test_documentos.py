"""Ciclo dos documentos: situação, pausa, envio e parecer."""

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from conftest import Cliente, Con, Entrar, Subir, em_fila, formar_equipe, participar, sair_da_equipe
from test_rotas_mentor import Pessoa, mentorar, vincular

from criarce.banco import Pool
from criarce.documentos.ciclo import Ciclo, Envio, ParecerDado, Resultado, ler_ciclo
from criarce.equipes.repositorio import desfazer_equipe
from criarce.erros import Conflito, NaoEncontrado
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import travar_pessoas

AGORA = datetime(2026, 12, 25, 12, tzinfo=UTC)
PLANO, OUTRO_PLANO = UUID(int=1), UUID(int=2)
ENVIO = Envio(UUID(int=10), PLANO, 3, AGORA)
ACEITO = ParecerDado(UUID(int=20), "aceito", None, AGORA)
AJUSTES = ParecerDado(UUID(int=21), "ajustes", date(2027, 1, 15), AGORA)
CHAVE = "chave-de-teste-0001"
EM_AVALIACAO = {
    "erro": "Este documento está em avaliação. A edição volta quando o parecer chegar.",
    "motivo": "documento_em_avaliacao",
}
JA_ACEITO = {"erro": "Este documento foi aceito e fica só para leitura.", "motivo": "documento_aceito"}


# O ciclo, sem banco


@pytest.mark.parametrize(
    ("ciclo", "tem_documento", "situacao"),
    [
        (Ciclo(), False, "nao-iniciado"),
        (Ciclo(), True, "em-preenchimento"),
        (Ciclo(ENVIO), True, "em-avaliacao"),
        (Ciclo(ENVIO, AJUSTES), True, "ajustes"),
        (Ciclo(ENVIO, ACEITO), True, "aceito"),
    ],
)
def test_situacao_e_funcao_do_ultimo_envio_e_do_ultimo_parecer(
    ciclo: Ciclo, tem_documento: bool, situacao: str
) -> None:
    assert ciclo.situacao(tem_documento) == situacao


@pytest.mark.parametrize(
    ("ciclo", "entity_id", "motivo"),
    [
        (Ciclo(), PLANO, None),
        (Ciclo(ENVIO, AJUSTES), PLANO, None),
        (Ciclo(ENVIO), PLANO, "documento_em_avaliacao"),
        (Ciclo(ENVIO), OUTRO_PLANO, "documento_em_avaliacao"),
        (Ciclo(ENVIO, ACEITO), PLANO, "documento_aceito"),
        (Ciclo(ENVIO, AJUSTES), OUTRO_PLANO, "outro_plano"),
    ],
)
def test_transicoes_do_envio(ciclo: Ciclo, entity_id: UUID, motivo: str | None) -> None:
    if not motivo:
        return ciclo.conferir_envio(entity_id)
    with pytest.raises(Conflito) as recusa:
        ciclo.conferir_envio(entity_id)
    assert recusa.value.motivo == motivo


OUTRO_ENVIO, OUTRO_PARECER = UUID(int=11), UUID(int=29)


@pytest.mark.parametrize(
    ("parecer", "resultado", "envio_lido", "parecer_visto", "motivo"),
    [
        (None, "aceito", ENVIO.id, None, None),
        (None, "ajustes", ENVIO.id, None, None),
        (AJUSTES, "ajustes", ENVIO.id, AJUSTES.id, None),
        (ACEITO, "aceito", ENVIO.id, ACEITO.id, None),
        (ACEITO, "ajustes", ENVIO.id, ACEITO.id, None),
        (AJUSTES, "aceito", ENVIO.id, AJUSTES.id, "aguarda_novo_envio"),
        (None, "aceito", OUTRO_ENVIO, None, "documento_alterado"),
        (ACEITO, "ajustes", ENVIO.id, None, "parecer_alterado"),
        (ACEITO, "ajustes", ENVIO.id, OUTRO_PARECER, "parecer_alterado"),
        # O envio lido vem antes do parecer visto, e este, antes do aceite durante os ajustes.
        (ACEITO, "aceito", OUTRO_ENVIO, None, "documento_alterado"),
        (AJUSTES, "aceito", ENVIO.id, None, "parecer_alterado"),
    ],
)
def test_transicoes_do_parecer(
    parecer: ParecerDado | None, resultado: Resultado, envio_lido: UUID, parecer_visto: UUID | None, motivo: str | None
) -> None:
    ciclo = Ciclo(ENVIO, parecer)
    if not motivo:
        return ciclo.conferir_parecer(resultado, envio_lido, parecer_visto)
    with pytest.raises(Conflito) as recusa:
        ciclo.conferir_parecer(resultado, envio_lido, parecer_visto)
    assert recusa.value.motivo == motivo


def test_sem_envio_nao_ha_o_que_avaliar() -> None:
    with pytest.raises(NaoEncontrado):
        Ciclo().conferir_parecer("aceito", ENVIO.id, None)


# A pausa, com o banco


@pytest.fixture
async def ana(entrar: Entrar) -> Cliente:
    return (await entrar("ana@exemplo.com"))[0]


# Direto no banco, na conta em que o plano está.
async def enviar(con: Con, versao: str) -> UUID:
    entity_id, _, numero = versao.partition(".")
    envio: UUID = await con.fetchval(
        "insert into entities.documento_envios"
        " (id, account_hash, equipe_id, tipo, entity_id, versao, natural_key_hash, enviado_por)"
        " select $1, account_hash, $2, 'plano', entity_id, $4, natural_key_hash, (select id from users limit 1)"
        " from entities.entity_registry where entity_id = $3 returning id",
        uuid4(),
        uuid4(),
        UUID(entity_id),
        int(numero),
    )
    return envio


async def avaliar(con: Con, envio: UUID, resultado: Resultado) -> None:
    await con.execute(
        "insert into entities.pareceres (account_hash, envio_id, resultado, prazo, mentor_id, envelope)"
        " select account_hash, id, $2, $3, enviado_por, '\\x00' from entities.documento_envios where id = $1",
        envio,
        resultado,
        date(2027, 1, 15) if resultado == "ajustes" else None,
    )


async def criar(cliente: Cliente, nome: str = "A") -> tuple[str, str]:
    r = await cliente.criar({"nome": nome})
    assert r.status_code == 201
    return r.json()["id"], r.headers["plano-versao"]


async def capa(cliente: Cliente, plano_id: str, base: str | None, empresa: str = "Sol", chave: str = "") -> Any:
    return await cliente.salvar(plano_id, "capa", {"empresa": empresa}, chave, base=base)


async def test_pausa_recusa_secao(ana: Cliente, con: Con) -> None:
    plano_id, versao = await criar(ana)
    envio = await enviar(con, versao)
    velha = versao.replace(".1", ".9")
    # A pausa vem antes da comparação com a base.
    for base in (versao, velha):
        r = await capa(ana, plano_id, base)
        assert (r.status_code, r.json()) == (409, EM_AVALIACAO)
    await avaliar(con, envio, "aceito")
    r = await capa(ana, plano_id, versao)
    assert (r.status_code, r.json()) == (409, JA_ACEITO)
    aberto = await ana.abrir(plano_id)
    assert (aberto.headers["plano-versao"], aberto.json()["capa"]["empresa"]) == (versao, "")
    # O último parecer é o que vale: reabrir libera a edição, e o novo envio a pausa de novo.
    await avaliar(con, envio, "ajustes")
    r = await capa(ana, plano_id, versao)
    assert r.status_code == 200
    await enviar(con, r.headers["plano-versao"])
    assert (await capa(ana, plano_id, r.headers["plano-versao"], "Lua")).json() == EM_AVALIACAO


async def test_outro_plano_continua_livre(ana: Cliente, con: Con) -> None:
    _, enviado = await criar(ana)
    outro_id, outro = await criar(ana, "B")
    await enviar(con, enviado)
    assert (await capa(ana, outro_id, outro)).status_code == 200


async def test_repeticao_na_pausa_devolve_o_original(ana: Cliente, con: Con) -> None:
    plano_id, versao = await criar(ana)
    gravado = await capa(ana, plano_id, versao, chave=CHAVE)
    await enviar(con, gravado.headers["plano-versao"])
    repetido = await capa(ana, plano_id, versao, chave=CHAVE)
    assert repetido.status_code == 200
    assert repetido.headers["plano-versao"] == gravado.headers["plano-versao"]


async def test_sem_base_e_recusado(ana: Cliente) -> None:
    plano_id, _ = await criar(ana)
    r = await capa(ana, plano_id, None)
    assert (r.status_code, r.json()["motivo"]) == (409, "secao_alterada")
    assert (await ana.abrir(plano_id)).json()["capa"]["empresa"] == ""


async def test_o_ciclo_lido_e_o_do_ultimo_envio_e_de_um_so_tipo(ana: Cliente, con: Con) -> None:
    _, versao = await criar(ana)
    conta = await con.fetchval("select account_hash from entities.entity_registry")
    assert await ler_ciclo(con, conta, "plano") == Ciclo()
    primeiro = await enviar(con, versao)
    await avaliar(con, primeiro, "ajustes")
    lido = await ler_ciclo(con, conta, "plano")
    assert lido.envio and lido.parecer
    assert (lido.envio.id, lido.envio.versao, lido.parecer.prazo) == (primeiro, 1, date(2027, 1, 15))
    segundo = await enviar(con, versao)
    novo = await ler_ciclo(con, conta, "plano")
    assert novo.envio and novo == replace(novo, parecer=None) and novo.envio.id == segundo
    assert await ler_ciclo(con, conta, "requisitos") == Ciclo()


# O envio


URL = "/api/documentos"
ENVIAR = f"{URL}/plano/envio"
VAZIO = {
    "tipo": "plano",
    "situacao": "nao-iniciado",
    "planoId": None,
    "enviadoEm": None,
    "prazo": None,
    "mentor": None,
    "representante": None,
    "impedimento": "sem_equipe",
}
FINANCEIRO = {
    "investimentoFixo": {"moveis": {"itens": [{"descricao": "Bancada", "valor": 900}]}},
    "faturamento": {"produtos": [{"descricao": "Boia", "quantidade": 10, "preco": 50}]},
    "custosFixos": {"agua": 80},
}


@dataclass(frozen=True)
class Equipe:
    id: UUID
    ana: Pessoa
    bia: Pessoa
    helena: Pessoa


@pytest.fixture
async def equipe(entrar: Entrar, con: Con, pool: Pool, chaves: Chaves) -> Equipe:
    ana, bia = [(await entrar(f"{nome}@exemplo.com"))[:2] for nome in ("ana", "bia")]
    helena = await mentorar(entrar, con, "helena@exemplo.com")
    await con.execute(
        "update users set name = initcap(split_part(email, '@', 1)) || ' Prado' where email not like 'bia%'"
    )
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id, bia[1].usuario_id)
    await vincular(con, helena, equipe_id)
    return Equipe(equipe_id, ana, bia, helena)


async def completo(cliente: Cliente, nome: str = "A") -> tuple[str, str]:
    plano_id, _ = await criar(cliente, nome)
    await cliente.salvar(plano_id, "sumario", {"resumoNegocio": "Boias para a pesca artesanal"})
    r = await cliente.salvar(plano_id, "financeiro", FINANCEIRO)
    assert r.status_code == 200
    return plano_id, r.headers["plano-versao"]


async def pedir_envio(
    cliente: Cliente, plano_id: str, versao: str, chave: str | None = "", url: str = ENVIAR
) -> httpx.Response:
    return await cliente.gravar("POST", url, {"planoId": plano_id, "versao": versao}, chave)


async def ler_documento(cliente: Cliente) -> Any:
    r = await cliente.http.get(URL, headers=cliente.headers)
    assert (r.status_code, r.headers["cache-control"]) == (200, "no-store")
    (documento,) = r.json()["documentos"]
    return documento


async def recusa(pedido: Awaitable[httpx.Response]) -> tuple[int, str]:
    r = await pedido
    corpo = r.json()
    assert corpo["erro"]
    return r.status_code, corpo["motivo"]


async def total_de_envios(con: Con) -> int:
    total: int = await con.fetchval("select count(*) from entities.documento_envios")
    return total


async def test_o_envio_completo_muda_a_situacao_para_toda_a_equipe(equipe: Equipe, con: Con) -> None:
    (ana, acesso), (bia, _) = equipe.ana, equipe.bia
    da_equipe = {**VAZIO, "mentor": "Helena Prado", "representante": "Ana Prado", "impedimento": None}
    assert await ler_documento(ana) == da_equipe
    plano_id, versao = await completo(bia)
    assert await ler_documento(ana) == {**da_equipe, "situacao": "em-preenchimento"}
    assert (await ler_documento(bia))["impedimento"] == "nao_representante"

    r = await pedir_envio(ana, plano_id, versao)
    assert r.status_code == 201
    enviado = r.json()
    assert enviado == {**da_equipe, "situacao": "em-avaliacao", "planoId": plano_id, "enviadoEm": enviado["enviadoEm"]}
    assert abs(datetime.fromisoformat(enviado["enviadoEm"]) - datetime.now(UTC)).total_seconds() < 60
    assert await ler_documento(ana) == enviado
    assert await ler_documento(bia) == {**enviado, "impedimento": "nao_representante"}
    linha = await con.fetchrow("select * from entities.documento_envios")
    assert linha
    assert (linha["equipe_id"], linha["enviado_por"]) == (equipe.id, acesso.usuario_id)
    assert f"{linha['entity_id']}.{linha['versao']}" == versao
    assert await con.fetchval(
        "select payload_delta->>'envio' from ledger.transactions order by created_at desc"
    ) == str(linha["id"])
    # A pausa vale para todos.
    assert (await capa(bia, plano_id, versao)).json() == EM_AVALIACAO


async def test_o_prazo_aparece_nos_ajustes_e_o_novo_envio_o_retira(equipe: Equipe, con: Con) -> None:
    ana = equipe.ana[0]
    plano_id, versao = await completo(ana)
    assert (await pedir_envio(ana, plano_id, versao)).status_code == 201
    envio = await con.fetchval("select id from entities.documento_envios")
    await avaliar(con, envio, "ajustes")
    documento = await ler_documento(ana)
    assert (documento["situacao"], documento["prazo"]) == ("ajustes", "2027-01-15")
    # O prazo orienta: sem mudar nada, a startup pode enviar de novo.
    novo = await pedir_envio(ana, plano_id, versao)
    assert (novo.status_code, novo.json()["situacao"], novo.json()["prazo"]) == (201, "em-avaliacao", None)
    assert await total_de_envios(con) == 2


async def test_repetir_com_a_mesma_chave_mantem_um_envio(equipe: Equipe, con: Con) -> None:
    ana = equipe.ana[0]
    plano_id, versao = await completo(ana)
    primeiro, segundo = [await pedir_envio(ana, plano_id, versao, CHAVE) for _ in range(2)]
    assert (primeiro.status_code, segundo.status_code) == (201, 201)
    assert primeiro.json() == segundo.json()
    assert await total_de_envios(con) == 1


async def test_sem_equipe_sem_colega_ou_sem_mentor_o_envio_diz_o_motivo(
    entrar: Entrar, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana, acesso, _ = await entrar("ana@exemplo.com")
    plano_id, versao = await completo(ana)

    async def conferir(motivo: str, plano_id: str, versao: str) -> None:
        assert (await ler_documento(ana))["impedimento"] == motivo
        assert await recusa(pedir_envio(ana, plano_id, versao)) == (409, motivo)

    await conferir("sem_equipe", plano_id, versao)
    equipe_id = await formar_equipe(con, pool, chaves, acesso.usuario_id)
    da_equipe = await completo(ana)
    await conferir("equipe_incompleta", *da_equipe)
    bia = uuid4()
    await participar(con, equipe_id, bia)
    await conferir("sem_mentor", *da_equipe)
    await vincular(con, await mentorar(entrar, con, "helena@exemplo.com"), equipe_id)
    assert (await ler_documento(ana))["impedimento"] is None
    await sair_da_equipe(con, bia)
    await conferir("equipe_incompleta", *da_equipe)
    assert await total_de_envios(con) == 0
    # O documento segue editável.
    assert (await capa(ana, *da_equipe)).status_code == 200


async def test_plano_incompleto_ou_mudado_por_um_colega_nao_e_enviado(equipe: Equipe, con: Con) -> None:
    ana, bia = equipe.ana[0], equipe.bia[0]
    plano_id, versao = await criar(ana)
    assert await recusa(pedir_envio(ana, plano_id, versao)) == (409, "documento_incompleto")
    plano_id, lida = await completo(ana, "B")
    r = await capa(bia, plano_id, lida)
    assert (await pedir_envio(ana, plano_id, lida)).json() == {
        "erro": "Um colega atualizou o plano. Confira o texto e envie de novo.",
        "motivo": "documento_alterado",
    }
    assert await total_de_envios(con) == 0
    # A chave de um pedido recusado continua livre.
    assert await recusa(pedir_envio(ana, plano_id, lida, CHAVE)) == (409, "documento_alterado")
    assert (await pedir_envio(ana, plano_id, r.headers["plano-versao"], CHAVE)).status_code == 201


async def test_o_plano_da_jornada_nao_muda_depois_do_primeiro_envio(equipe: Equipe, con: Con) -> None:
    ana = equipe.ana[0]
    plano, outro = await completo(ana), await completo(ana, "B")
    assert (await pedir_envio(ana, *plano)).status_code == 201
    for pedido in (plano, outro):
        assert await recusa(pedir_envio(ana, *pedido)) == (409, "documento_em_avaliacao")
    envio = await con.fetchval("select id from entities.documento_envios")
    await avaliar(con, envio, "ajustes")
    assert await recusa(pedir_envio(ana, *outro)) == (409, "outro_plano")
    await avaliar(con, envio, "aceito")
    assert await recusa(pedir_envio(ana, *plano)) == (409, "documento_aceito")
    assert (await ler_documento(ana))["planoId"] == plano[0]


async def test_so_a_representante_envia(equipe: Equipe, con: Con) -> None:
    pedido = await completo(equipe.ana[0])
    r = await pedir_envio(equipe.bia[0], *pedido)
    assert (r.status_code, r.json()) == (403, {"erro": "Só a pessoa representante pode fazer isso."})
    helena, acesso = equipe.helena
    for tipo in ("mentor", "criarce"):
        await con.execute("update users set tipo = $1 where id = $2", tipo, acesso.usuario_id)
        assert (await pedir_envio(helena, *pedido)).status_code == 403
        assert (await helena.http.get(URL, headers=helena.headers)).status_code == 403
    assert await total_de_envios(con) == 0


async def test_pedido_fora_do_formato(equipe: Equipe) -> None:
    ana = equipe.ana[0]
    plano_id, versao = await completo(ana)
    assert (await pedir_envio(ana, plano_id, versao, None)).status_code == 400
    assert (await ana.gravar("POST", ENVIAR, {"planoId": plano_id})).status_code == 400
    for tipo in ("requisitos", "PLANO", "x"):
        assert (await pedir_envio(ana, plano_id, versao, url=f"{URL}/{tipo}/envio")).status_code == 404
    for desconhecido in ("nao-existe", "a.b"):
        assert (await pedir_envio(ana, desconhecido, versao)).status_code == 404
    assert (await Cliente(ana.http).http.get(URL)).status_code == 401


async def test_o_aviso_por_email_so_e_prometido_com_o_envio_configurado(equipe: Equipe, subir: Subir) -> None:
    for env, esperado in (({}, False), ({"RESEND_FROM": "CriarCE <aviso@exemplo.com>"}, True)):
        http = await subir(**env)
        assert (await http.get(URL, headers=equipe.ana[0].headers)).json()["avisoPorEmail"] == esperado
    sem_login = await subir(AUTH_DESATIVADA="1")
    assert (await sem_login.get(URL)).json() == {"documentos": [VAZIO], "avisoPorEmail": False}


# As filas do envio


def travar_o_vinculo(con: Con) -> Callable[[], Awaitable[Any]]:
    return lambda: con.execute("select from vinculos for update")


async def test_dois_planos_ao_mesmo_tempo(equipe: Equipe, con: Con, pool: Pool) -> None:
    ana = equipe.ana[0]
    um, outro = await completo(ana), await completo(ana, "B")
    respostas = await em_fila(con, pool, travar_o_vinculo(con), pedir_envio(ana, *um), pedir_envio(ana, *outro))
    assert [r.status_code for r in respostas] == [201, 409]
    assert respostas[1].json()["motivo"] == "documento_em_avaliacao"
    assert await total_de_envios(con) == 1
    assert (await ler_documento(ana))["planoId"] == um[0]


async def test_vinte_gravacoes_e_um_envio(equipe: Equipe, con: Con) -> None:
    ana, bia = equipe.ana[0], equipe.bia[0]
    plano_id, _ = await completo(ana)
    corpos: dict[str, Callable[[str], Any]] = {
        "capa": lambda v: {"empresa": v},
        "operacional": lambda v: {"funcoes": v},
        "mercado": lambda v: {"segmentacao": {"cultural": v}},
        "marketing": lambda v: {"promocao": {"brindes": v}},
        "fofa": lambda v: {"forcas": [v]},
    }

    # Com uma gravação já confirmada, o envio disputa com as que ainda estão a caminho.
    primeira = asyncio.Event()

    async def salvar(secao: str, corpo: Any) -> httpx.Response:
        r = await bia.salvar(plano_id, secao, corpo)
        if r.status_code == 200:
            primeira.set()
        return r

    async def enviar_o_atual() -> str:
        await primeira.wait()
        while True:
            versao = (await ana.abrir(plano_id)).headers["plano-versao"]
            r = await pedir_envio(ana, plano_id, versao)
            if r.status_code == 201:
                return versao
            assert r.json()["motivo"] == "documento_alterado"

    pedidos = [(secao, corpos[secao](f"v{n}")) for n, secao in enumerate(list(corpos) * 4)]
    enviada, *gravacoes = await asyncio.wait_for(
        asyncio.gather(enviar_o_atual(), *(salvar(secao, corpo) for secao, corpo in pedidos)), 60
    )
    gravadas = {}
    for (secao, _), r in zip(pedidos, gravacoes, strict=True):
        if r.status_code == 200:
            gravadas[int(r.headers["plano-versao"].split(".")[1])] = (secao, r.json()[secao])
        else:
            assert r.json()["motivo"] in ("documento_em_avaliacao", "secao_alterada")
    numero = int(enviada.split(".")[1])
    assert gravadas and max(gravadas) <= numero
    assert await con.fetchval("select max(version) from entities.entity_versions") == numero
    # O texto enviado, que é o atual, tem a última gravação confirmada de cada seção.
    atual = await ana.abrir(plano_id)
    assert atual.headers["plano-versao"] == enviada
    for secao, texto in {secao: texto for _, (secao, texto) in sorted(gravadas.items())}.items():
        assert atual.json()[secao] == texto


@pytest.mark.parametrize("envio_antes", [True, False])
async def test_envio_e_desfazer_ao_mesmo_tempo(
    envio_antes: bool, equipe: Equipe, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana, acesso = equipe.ana
    plano_id, versao = await completo(ana)
    pedidos = [pedir_envio(ana, plano_id, versao), desfazer_equipe(pool, chaves, equipe.id)]
    respostas = await em_fila(
        con, pool, lambda: travar_pessoas(con, [acesso.usuario_id]), *(pedidos if envio_antes else reversed(pedidos))
    )
    r = respostas[0 if envio_antes else 1]
    assert r.status_code == (201 if envio_antes else 409)
    if not envio_antes:
        assert r.json()["motivo"] == "fora_da_equipe"
    # O documento volta à pessoa em preenchimento, e o envio fica guardado com a equipe encerrada.
    assert await ler_documento(ana) == {**VAZIO, "situacao": "em-preenchimento"}
    assert await total_de_envios(con) == int(envio_antes)
    assert (await capa(ana, plano_id, (await ana.abrir(plano_id)).headers["plano-versao"])).status_code == 200


@pytest.mark.parametrize("envio_antes", [True, False])
async def test_envio_e_encerrar_acesso_ao_mesmo_tempo(
    envio_antes: bool, equipe: Equipe, entrar: Entrar, con: Con, pool: Pool
) -> None:
    ana = equipe.ana[0]
    criarce, acesso, _ = await entrar("equipe@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    url = f"/api/administracao/mentores/{equipe.helena[1].usuario_id}/encerrar"
    pedidos = [pedir_envio(ana, *await completo(ana)), criarce.gravar("POST", url, b"", None)]
    respostas = await em_fila(con, pool, travar_o_vinculo(con), *(pedidos if envio_antes else reversed(pedidos)))
    codigos = [r.status_code for r in respostas]
    assert codigos == ([201, 204] if envio_antes else [204, 409])
    documento = await ler_documento(ana)
    assert (documento["mentor"], documento["impedimento"]) == (None, "sem_mentor")
    assert documento["situacao"] == ("em-avaliacao" if envio_antes else "em-preenchimento")
