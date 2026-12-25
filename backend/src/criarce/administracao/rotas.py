"""Rotas `/api/administracao`, só para a equipe do CriarCE."""

from uuid import UUID

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

from criarce.auditoria import registrar_ato
from criarce.banco import conexao
from criarce.convites import repositorio
from criarce.convites.repositorio import Convite
from criarce.convites.rotas import conta_de_quem_age, enviar, exigir_envio
from criarce.login.dependencias import AcessoCriarce
from criarce.login.rotas import Email, ler_corpo

rotas = APIRouter()


class PedidoDeConvite(BaseModel):
    email: Email


class Convites(BaseModel):
    convites: list[Convite]
    emailConfigurado: bool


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
