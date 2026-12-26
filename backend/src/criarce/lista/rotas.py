"""Rotas da Lista de Compras: o mentor a monta e envia; a startup lê só o que foi enviado."""

from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from criarce.banco import Pool, assumir_mentor, conexao, voltar_ao_app
from criarce.lista.historico import POR_PAGINA, montar
from criarce.lista.precos import pesquisar_item
from criarce.lista.repositorio import (
    MAX_ITENS,
    ItemEnviado,
    enviada_em,
    enviar_lista,
    gravar_itens,
    ler_atual,
    ler_envios,
    ler_versoes,
    na_tela,
)
from criarce.login.dependencias import AcessoMentor, AcessoStartup
from criarce.login.rotas import ler_corpo
from criarce.login.sessoes import Acesso
from criarce.mentor.rotas import abrir_conta_da_startup, exigir_vinculo
from criarce.planos.rotas import chave_idempotencia, chaves_do_app, resposta_json
from criarce.planos.schema import iso
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, abrir_conta, conferir_chave_mestra
from criarce.vinculos import ler_nome

rotas = APIRouter()

_DO_MENTOR = "/api/mentor/startups/{startup_id}/lista"
_MAX_VERSAO = 999_999_999


def _sem_repetir(itens: list[ItemEnviado]) -> list[ItemEnviado]:
    if len({item.id for item in itens}) < len(itens):
        raise ValueError("item repetido")
    return itens


class _Pedido(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PedidoDeLista(_Pedido):
    # A versão lida. Nula quando a lista ainda não existia.
    versao: Annotated[int, Field(ge=1, le=_MAX_VERSAO)] | None
    itens: Annotated[list[ItemEnviado], Field(max_length=MAX_ITENS), AfterValidator(_sem_repetir)]


class PedidoDeEnvioDaLista(_Pedido):
    versao: Annotated[int, Field(ge=1, le=_MAX_VERSAO)]


# Uma só fotografia do banco: a versão, os itens e a data do envio são do mesmo instante.
async def _ler(pool: Pool, chaves: Chaves, conta: Conta, acesso: Acesso) -> dict[str, Any]:
    assert conta.equipe_id
    async with conexao(pool) as con, con.transaction(isolation="repeatable_read"):
        await exigir_vinculo(con, acesso, conta.equipe_id)
        nome = await ler_nome(con, chaves, conta.equipe_id)
        await assumir_mentor(con, acesso.usuario_id, conta.account_hash)
        atual, enviada = await ler_atual(con, conta), await enviada_em(con, conta.account_hash)
        await voltar_ao_app(con)
    return {
        "startup": nome,
        "versao": atual.numero if atual else None,
        "itens": [na_tela(item) for item in atual.itens] if atual else [],
        "enviadaEm": enviada,
    }


@rotas.get(_DO_MENTOR)
async def ler(startup_id: str, request: Request, acesso: AcessoMentor) -> Response:
    conta = await abrir_conta_da_startup(request, acesso, startup_id)
    return resposta_json(await _ler(request.app.state.pool, chaves_do_app(request.app), conta, acesso))


@rotas.put(_DO_MENTOR)
async def gravar(startup_id: str, request: Request, acesso: AcessoMentor) -> Response:
    chave = chave_idempotencia(request)
    pedido = await ler_corpo(request, PedidoDeLista, "Pedido inválido.")
    conta = await abrir_conta_da_startup(request, acesso, startup_id)
    pool = request.app.state.pool
    await gravar_itens(pool, conta, acesso.usuario_id, pedido.versao, pedido.itens, chave)
    return resposta_json(await _ler(pool, chaves_do_app(request.app), conta, acesso))


@rotas.post(f"{_DO_MENTOR}/envios")
async def enviar(startup_id: str, request: Request, acesso: AcessoMentor) -> Response:
    chave = chave_idempotencia(request)
    pedido = await ler_corpo(request, PedidoDeEnvioDaLista, "Pedido inválido.")
    conta = await abrir_conta_da_startup(request, acesso, startup_id)
    pool, login = request.app.state.pool, request.app.state.config.login
    await enviar_lista(pool, conta, acesso.usuario_id, pedido.versao, chave, bool(login and login.avisos))
    return resposta_json(await _ler(pool, chaves_do_app(request.app), conta, acesso), 201)


@rotas.post(f"{_DO_MENTOR}/itens/{{item_id}}/precos")
async def pesquisar_precos(startup_id: str, item_id: str, request: Request, acesso: AcessoMentor) -> Response:
    chave = chave_idempotencia(request)
    servico = request.app.state.precos
    if not servico:
        raise HTTPException(404, "Pesquisa indisponível.")
    conta = await abrir_conta_da_startup(request, acesso, startup_id)
    pool = request.app.state.pool
    await pesquisar_item(pool, request.app.state.http, servico, conta, acesso, item_id, chave)
    return resposta_json(await _ler(pool, chaves_do_app(request.app), conta, acesso))


@rotas.get(f"{_DO_MENTOR}/historico")
async def ler_historico(
    startup_id: str,
    request: Request,
    acesso: AcessoMentor,
    antes: Annotated[int | None, Query(ge=1, le=_MAX_VERSAO)] = None,
) -> Response:
    conta = await abrir_conta_da_startup(request, acesso, startup_id)
    assert conta.equipe_id
    async with conexao(request.app.state.pool) as con, con.transaction(isolation="repeatable_read"):
        await exigir_vinculo(con, acesso, conta.equipe_id)
        await assumir_mentor(con, acesso.usuario_id, conta.account_hash)
        versoes = await ler_versoes(con, conta, POR_PAGINA + 1, antes=antes)
    alteracoes = [alteracao.model_dump(exclude_none=True) for alteracao in montar(versoes)]
    proxima = versoes[POR_PAGINA - 1].numero if len(versoes) > POR_PAGINA else None
    return resposta_json({"alteracoes": alteracoes, "proxima": proxima})


@rotas.get("/api/documentos/lista")
async def ler_recebida(request: Request, acesso: AcessoStartup) -> Response:
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    await conferir_chave_mestra(pool, chaves)
    envios = await ler_envios(pool, await abrir_conta(pool, chaves, acesso))
    return resposta_json(
        {
            "envios": [
                {
                    "enviadaEm": iso(envio.criada_em),
                    "autoria": envio.autoria,
                    "itens": [
                        {campo: v for campo, v in na_tela(item).items() if campo != "id"} for item in envio.itens
                    ],
                }
                for envio in envios
            ]
        }
    )
