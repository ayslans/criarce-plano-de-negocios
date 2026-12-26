"""Rotas `/api/mentor`: as startups que o mentor acompanha e a avaliação do que elas enviaram."""

from uuid import UUID

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

from criarce.banco import Conexao, Pool, assumir_mentor, conexao, voltar_ao_app
from criarce.documentos import DA_STARTUP, TipoDocumento
from criarce.documentos.ciclo import Ciclo, Situacao, ler_ciclo
from criarce.documentos.guarda import tem_ativo
from criarce.documentos.pareceres import ler_enviado, ler_pedido, registrar
from criarce.documentos.pareceres import listar as listar_pareceres
from criarce.documentos.rotas import exigir_tipo
from criarce.erros import JsonInvalido, SemVinculo
from criarce.lista.repositorio import enviada_em
from criarce.login.dependencias import AcessoMentor
from criarce.login.sessoes import Acesso
from criarce.planos.rotas import chave_idempotencia, chaves_do_app, resposta_json
from criarce.planos.schema import iso, ler_json
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import Conta, abrir_conta_da_equipe, conferir_chave_mestra, sujeito_da_equipe
from criarce.vinculos import ha_vinculo, ler_nome, listar_acompanhadas

rotas = APIRouter()


class DocumentoDaStartup(BaseModel):
    tipo: str
    situacao: Situacao
    enviadoEm: str | None
    prazo: str | None


class StartupDoMentor(BaseModel):
    id: UUID
    nome: str
    documentos: list[DocumentoDaStartup]
    listaEnviadaEm: str | None


# Lido aqui, e não pelo FastAPI: um id fora do formato vira um que nenhuma equipe tem, e segue o caminho dos demais.
def _id(valor: str) -> UUID:
    try:
        return UUID(valor)
    except ValueError:
        return UUID(int=0)


async def _documento(con: Conexao, mentor_id: UUID, conta: str, tipo: str) -> tuple[Ciclo, DocumentoDaStartup]:
    iniciado = await tem_ativo(con, conta, tipo)
    await assumir_mentor(con, mentor_id, conta)
    ciclo = await ler_ciclo(con, conta, tipo)
    await voltar_ao_app(con)
    prazo = ciclo.parecer.prazo if ciclo.parecer else None
    return ciclo, DocumentoDaStartup(
        tipo=tipo,
        situacao=ciclo.situacao(iniciado),
        enviadoEm=iso(ciclo.envio.enviado_em) if ciclo.envio else None,
        prazo=prazo.isoformat() if prazo else None,
    )


# A conta da equipe não é aberta: basta o hash dela, e a chave dos documentos fica fora do pedido.
async def _startup(con: Conexao, chaves: Chaves, mentor_id: UUID, equipe_id: UUID, nome: str) -> StartupDoMentor:
    conta = account_hash(chaves, sujeito_da_equipe(equipe_id))
    documentos = [(await _documento(con, mentor_id, conta, tipo))[1] for tipo in DA_STARTUP]
    await assumir_mentor(con, mentor_id, conta)
    enviada = await enviada_em(con, conta)
    await voltar_ao_app(con)
    return StartupDoMentor(id=equipe_id, nome=nome, documentos=documentos, listaEnviadaEm=enviada)


async def exigir_vinculo(con: Conexao, acesso: Acesso, equipe_id: UUID) -> None:
    if not await ha_vinculo(con, acesso.usuario_id, equipe_id):
        raise SemVinculo


@rotas.get("/api/mentor/startups")
async def listar(request: Request, acesso: AcessoMentor) -> Response:
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        acompanhadas = await listar_acompanhadas(con, chaves, acesso.usuario_id)
        startups = [await _startup(con, chaves, acesso.usuario_id, equipe_id, nome) for equipe_id, nome in acompanhadas]
    return resposta_json({"startups": [startup.model_dump(mode="json") for startup in startups]})


@rotas.get("/api/mentor/startups/{startup_id}")
async def ler(startup_id: str, request: Request, acesso: AcessoMentor) -> Response:
    pool, chaves, equipe_id = request.app.state.pool, chaves_do_app(request.app), _id(startup_id)
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        await exigir_vinculo(con, acesso, equipe_id)
        nome = await ler_nome(con, chaves, equipe_id)
        startup = await _startup(con, chaves, acesso.usuario_id, equipe_id, nome)
    return resposta_json(startup.model_dump(mode="json"))


# O vínculo vem antes da conta: abrir a de uma startup que não existe a criaria.
async def abrir_conta_da_startup(request: Request, acesso: Acesso, startup_id: str) -> Conta:
    pool, chaves, equipe_id = request.app.state.pool, chaves_do_app(request.app), _id(startup_id)
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con:
        await exigir_vinculo(con, acesso, equipe_id)
    return await abrir_conta_da_equipe(pool, chaves, equipe_id, acesso)


# Uma só fotografia do banco: a situação, o histórico e o conteúdo são do mesmo envio.
async def _ler_documento(
    pool: Pool, chaves: Chaves, conta: Conta, acesso: Acesso, tipo: TipoDocumento
) -> dict[str, object]:
    assert conta.equipe_id
    async with conexao(pool) as con, con.transaction(isolation="repeatable_read"):
        await exigir_vinculo(con, acesso, conta.equipe_id)
        nome = await ler_nome(con, chaves, conta.equipe_id)
        ciclo, documento = await _documento(con, acesso.usuario_id, conta.account_hash, tipo)
        await assumir_mentor(con, acesso.usuario_id, conta.account_hash)
        pareceres = await listar_pareceres(con, conta, tipo)
        enviado = documento.situacao in ("em-avaliacao", "aceito")
        conteudo = await ler_enviado(con, conta, tipo) if enviado else None
    return {
        "startup": nome,
        "situacao": documento.situacao,
        "enviadoEm": documento.enviadoEm,
        "envioId": str(ciclo.envio.id) if ciclo.envio else None,
        "pareceres": [parecer.model_dump(mode="json") for parecer in pareceres],
        "conteudo": conteudo,
    }


@rotas.get("/api/mentor/startups/{startup_id}/documentos/{tipo}")
async def ler_documento(startup_id: str, tipo: str, request: Request, acesso: AcessoMentor) -> Response:
    conhecido = exigir_tipo(tipo)
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    conta = await abrir_conta_da_startup(request, acesso, startup_id)
    return resposta_json(await _ler_documento(pool, chaves, conta, acesso, conhecido))


@rotas.post("/api/mentor/startups/{startup_id}/documentos/{tipo}/pareceres")
async def avaliar(startup_id: str, tipo: str, request: Request, acesso: AcessoMentor) -> Response:
    conhecido = exigir_tipo(tipo)
    chave = chave_idempotencia(request)
    try:
        corpo = ler_json(await request.body())
    except JsonInvalido:
        corpo = None
    pedido = ler_pedido(corpo)
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    conta = await abrir_conta_da_startup(request, acesso, startup_id)
    login = request.app.state.config.login
    await registrar(pool, conta, acesso.usuario_id, conhecido, pedido, chave, bool(login and login.avisos))
    return resposta_json(await _ler_documento(pool, chaves, conta, acesso, conhecido), 201)
