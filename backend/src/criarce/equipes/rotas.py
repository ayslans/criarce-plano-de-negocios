"""Rotas `/api/equipe`."""

from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from criarce.auditoria import registrar_ato
from criarce.banco import conexao
from criarce.convites import repositorio as convites
from criarce.convites.repositorio import Convite
from criarce.convites.rotas import conta_de_quem_age, enviar, exigir_envio
from criarce.equipes.repositorio import (
    Equipe,
    conferir_convidado,
    criar_equipe,
    desfazer_equipe,
    encerrar_participacao,
    ler_equipe,
    passar_representacao,
    sair,
    travar_como_representante,
)
from criarce.erros import ConviteNaoEncontrado, SoRepresentante
from criarce.login.dependencias import AcessoStartup
from criarce.login.rotas import Email, ler_corpo
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.rotas import chaves_do_app, resposta_json

rotas = APIRouter()


class PedidoDeConvite(BaseModel):
    email: Email


# A equipe da tela: uma aba antiga não tira a pessoa da equipe em que ela está agora.
class PedidoDeSaida(BaseModel):
    equipe: UUID


# Sem login, não há equipe.
def _exigir(acesso: Acesso | None) -> Acesso:
    if not acesso:
        raise HTTPException(404)
    return acesso


# Lido aqui, e não pelo FastAPI: um id fora do formato recebe a mesma resposta do de outra equipe.
def _id(valor: str) -> UUID:
    try:
        return UUID(valor)
    except ValueError:
        raise SoRepresentante from None


def _corpo(request: Request, equipe: Equipe) -> dict[str, object]:
    configurado = bool(request.app.state.config.login.resend_api_key)
    return {**equipe.model_dump(mode="json"), "emailConfigurado": configurado}


@rotas.get("/api/equipe")
async def ler(request: Request, acesso: AcessoStartup) -> Response:
    """Sem equipe, os documentos são os que a pessoa levaria a uma. Com equipe, os da equipe."""
    pessoa, pool, chaves = _exigir(acesso), request.app.state.pool, chaves_do_app(request.app)
    equipe = await ler_equipe(pool, chaves, pessoa)
    documentos = await RepositorioPlanos(pool, chaves, pessoa).listar()
    return resposta_json(
        {
            "equipe": equipe and _corpo(request, equipe),
            "documentos": [{"id": documento["id"], "nome": documento["nome"]} for documento in documentos],
        }
    )


@rotas.post("/api/equipe")
async def criar(request: Request, acesso: AcessoStartup) -> Response:
    pessoa = _exigir(acesso)
    equipe, nova = await criar_equipe(request.app.state.pool, chaves_do_app(request.app), pessoa)
    return resposta_json(_corpo(request, equipe), 201 if nova else 200)


# A auditoria do convite é da conta de quem o fez, como na administração.


@rotas.post("/api/equipe/convites")
async def convidar(request: Request, resposta: Response, acesso: AcessoStartup) -> Convite:
    pessoa = _exigir(acesso)
    email = (await ler_corpo(request, PedidoDeConvite, "Informe um e-mail válido.")).email
    exigir_envio(request)
    conta = await conta_de_quem_age(request, pessoa)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        equipe_id = await travar_como_representante(con, pessoa.usuario_id)
        await conferir_convidado(con, equipe_id, email)
        convite, token = await convites.convidar(con, "equipe", email, pessoa.usuario_id, equipe_id)
        if token:
            acao = "convite.criar" if convite.novo else "convite.reenviar"
            await registrar_ato(con, conta.account_hash, acao, convite=str(convite.id))
    if convite.novo:
        resposta.status_code = 201
    return await enviar(request, convite, "equipe", token) if token else convite


@rotas.post("/api/equipe/convites/{convite_id}/reenviar")
async def reenviar(convite_id: str, request: Request, acesso: AcessoStartup) -> Convite:
    pessoa, id_ = _exigir(acesso), _id(convite_id)
    exigir_envio(request)
    conta = await conta_de_quem_age(request, pessoa)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        equipe_id = await travar_como_representante(con, pessoa.usuario_id)
        try:
            convite, token = await convites.renovar(con, id_, equipe_id)
        except ConviteNaoEncontrado:
            raise SoRepresentante from None
        await registrar_ato(con, conta.account_hash, "convite.reenviar", convite=str(convite.id))
    return await enviar(request, convite, "equipe", token)


@rotas.post("/api/equipe/convites/{convite_id}/cancelar")
async def cancelar(convite_id: str, request: Request, acesso: AcessoStartup) -> Convite:
    pessoa, id_ = _exigir(acesso), _id(convite_id)
    conta = await conta_de_quem_age(request, pessoa)
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="read_committed"):
        equipe_id = await travar_como_representante(con, pessoa.usuario_id)
        try:
            convite, mudou = await convites.cancelar(con, id_, equipe_id)
        except ConviteNaoEncontrado:
            raise SoRepresentante from None
        if mudou:
            await registrar_ato(con, conta.account_hash, "convite.cancelar", convite=str(convite.id))
    return convite


# `participacao_id` é o `id` de cada pessoa em `Equipe`.
@rotas.post("/api/equipe/pessoas/{participacao_id}/encerrar")
async def encerrar(participacao_id: str, request: Request, acesso: AcessoStartup) -> Response:
    pessoa, id_ = _exigir(acesso), _id(participacao_id)
    equipe = await encerrar_participacao(request.app.state.pool, chaves_do_app(request.app), pessoa, id_)
    return resposta_json(_corpo(request, equipe))


@rotas.post("/api/equipe/pessoas/{participacao_id}/representar")
async def representar(participacao_id: str, request: Request, acesso: AcessoStartup) -> Response:
    pessoa, id_ = _exigir(acesso), _id(participacao_id)
    equipe = await passar_representacao(request.app.state.pool, chaves_do_app(request.app), pessoa, id_)
    return resposta_json(_corpo(request, equipe))


@rotas.post("/api/equipe/sair", status_code=204)
async def sair_da_equipe(request: Request, acesso: AcessoStartup) -> None:
    pessoa = _exigir(acesso)
    equipe_id = (await ler_corpo(request, PedidoDeSaida, "Pedido inválido.")).equipe
    await sair(request.app.state.pool, chaves_do_app(request.app), pessoa, equipe_id)


@rotas.post("/api/equipe/desfazer", status_code=204)
async def desfazer(request: Request, acesso: AcessoStartup) -> None:
    pessoa = _exigir(acesso)
    equipe_id = (await ler_corpo(request, PedidoDeSaida, "Pedido inválido.")).equipe
    await desfazer_equipe(request.app.state.pool, chaves_do_app(request.app), equipe_id, pessoa)
