"""Rotas `/api/administracao`, só para a equipe do CriarCE."""

from collections.abc import Awaitable, Callable
from uuid import UUID

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

from criarce import vinculos
from criarce.auditoria import registrar_ato
from criarce.banco import Conexao, conexao
from criarce.convites import repositorio
from criarce.convites.repositorio import Convite
from criarce.convites.rotas import conta_de_quem_age, enviar, exigir_envio
from criarce.jornada import avanco
from criarce.login.dependencias import AcessoCriarce
from criarce.login.rotas import Email, ler_corpo
from criarce.planos.rotas import chaves_do_app, resposta_json
from criarce.seguranca.conta import conferir_chave_mestra
from criarce.vinculos import Mentor

rotas = APIRouter()


class PedidoDeConvite(BaseModel):
    email: Email


class Convites(BaseModel):
    convites: list[Convite]
    emailConfigurado: bool


class Mentores(BaseModel):
    mentores: list[Mentor]


class PedidoDeVinculo(BaseModel):
    mentorId: UUID
    equipeId: UUID


class VinculoCriado(BaseModel):
    id: UUID


@rotas.get("/api/administracao/convites")
async def listar_convites(request: Request, acesso: AcessoCriarce) -> Convites:
    async with conexao(request.app.state.pool) as con:
        convites = await repositorio.listar(con, None)
    return Convites(convites=convites, emailConfigurado=bool(request.app.state.config.login.resend_api_key))


@rotas.post("/api/administracao/convites")
async def convidar(request: Request, resposta: Response, acesso: AcessoCriarce) -> Convite:
    email = (await ler_corpo(request, PedidoDeConvite, "Informe um e-mail válido.")).email
    exigir_envio(request)
    conta = await conta_de_quem_age(request, acesso)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        convite, token = await repositorio.convidar(con, "mentor", email, acesso.usuario_id)
        if token:
            acao = "convite.criar" if convite.novo else "convite.reenviar"
            await registrar_ato(con, conta.account_hash, acao, convite=str(convite.id))
    if convite.novo:
        resposta.status_code = 201
    return await enviar(request, convite, "mentor", token) if token else convite


@rotas.post("/api/administracao/convites/{convite_id}/reenviar")
async def reenviar(convite_id: UUID, request: Request, acesso: AcessoCriarce) -> Convite:
    exigir_envio(request)
    conta = await conta_de_quem_age(request, acesso)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        convite, token = await repositorio.renovar(con, convite_id)
        await registrar_ato(con, conta.account_hash, "convite.reenviar", convite=str(convite.id))
    return await enviar(request, convite, "mentor", token)


@rotas.post("/api/administracao/convites/{convite_id}/cancelar")
async def cancelar(convite_id: UUID, request: Request, acesso: AcessoCriarce) -> Convite:
    conta = await conta_de_quem_age(request, acesso)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        convite, mudou = await repositorio.cancelar(con, convite_id)
        if mudou:
            await registrar_ato(con, conta.account_hash, "convite.cancelar", convite=str(convite.id))
    return convite


@rotas.get("/api/administracao/mentores")
async def listar_mentores(request: Request, acesso: AcessoCriarce) -> Mentores:
    async with conexao(request.app.state.pool) as con:
        return Mentores(mentores=await vinculos.listar_mentores(con))


@rotas.post("/api/administracao/mentores/{mentor_id}/encerrar", status_code=204)
async def encerrar_acesso(mentor_id: UUID, request: Request, acesso: AcessoCriarce) -> None:
    conta = await conta_de_quem_age(request, acesso)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        if await vinculos.encerrar_acesso(con, mentor_id, acesso.usuario_id):
            await registrar_ato(con, conta.account_hash, "mentor.encerrar", mentor=str(mentor_id))


@rotas.get("/api/administracao/startups")
async def listar_startups(request: Request, acesso: AcessoCriarce) -> Response:
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con:
        startups = await vinculos.listar_startups(con, chaves)
    return resposta_json({"startups": [startup.model_dump(mode="json") for startup in startups]})


async def _registrar_fase(
    request: Request,
    acesso: AcessoCriarce,
    startup_id: UUID,
    fase: int,
    acao: str,
    mudar: Callable[[Conexao, UUID, int, UUID], Awaitable[bool]],
) -> None:
    conta = await conta_de_quem_age(request, acesso)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        if await mudar(con, startup_id, fase, acesso.usuario_id):
            await registrar_ato(con, conta.account_hash, acao, equipe=str(startup_id), fase=str(fase))


@rotas.post("/api/administracao/startups/{startup_id}/fases/{fase}/concluir", status_code=204)
async def concluir_fase(startup_id: UUID, fase: int, request: Request, acesso: AcessoCriarce) -> None:
    await _registrar_fase(request, acesso, startup_id, fase, "fase.concluir", avanco.concluir)


@rotas.post("/api/administracao/startups/{startup_id}/fases/{fase}/desfazer", status_code=204)
async def desfazer_fase(startup_id: UUID, fase: int, request: Request, acesso: AcessoCriarce) -> None:
    await _registrar_fase(request, acesso, startup_id, fase, "fase.desfazer", avanco.desfazer)


@rotas.post("/api/administracao/vinculos")
async def vincular(request: Request, resposta: Response, acesso: AcessoCriarce) -> VinculoCriado:
    pedido = await ler_corpo(request, PedidoDeVinculo, "Pedido inválido.")
    conta = await conta_de_quem_age(request, acesso)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        id_, novo = await vinculos.vincular(con, pedido.mentorId, pedido.equipeId, acesso.usuario_id)
        if novo:
            await registrar_ato(con, conta.account_hash, "vinculo.criar", vinculo=str(id_))
    if novo:
        resposta.status_code = 201
    return VinculoCriado(id=id_)


@rotas.post("/api/administracao/vinculos/{vinculo_id}/encerrar", status_code=204)
async def encerrar_vinculo(vinculo_id: UUID, request: Request, acesso: AcessoCriarce) -> None:
    conta = await conta_de_quem_age(request, acesso)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        if await vinculos.encerrar(con, vinculo_id, acesso.usuario_id):
            await registrar_ato(con, conta.account_hash, "vinculo.encerrar", vinculo=str(vinculo_id))
