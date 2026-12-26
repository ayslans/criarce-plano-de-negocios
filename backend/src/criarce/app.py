"""Criação da FastAPI, ciclo de vida, saúde e tratadores de erro."""

import asyncio
import logging
import socket
from collections.abc import AsyncIterator, Awaitable, Callable, Mapping
from contextlib import asynccontextmanager, suppress
from http import HTTPStatus

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.exceptions import HTTPException

from criarce.administracao.rotas import rotas as rotas_da_administracao
from criarce.banco import criar_pool
from criarce.config import Config, ler_config
from criarce.convites.rotas import rotas as rotas_dos_convites
from criarce.documentos.avisos import vigiar
from criarce.documentos.rotas import rotas as rotas_dos_documentos
from criarce.equipes.rotas import rotas as rotas_da_equipe
from criarce.erros import (
    BancoIndisponivel,
    CampoInvalido,
    ChaveMestraError,
    Conflito,
    ContaDeOutroTipo,
    ContaInativaError,
    ConviteNaoEncontrado,
    IdempotenciaError,
    LimiteDeEnvios,
    NaoEncontrado,
    NomeInvalido,
    SemVinculo,
    SoRepresentante,
    sem_mensagem,
)
from criarce.ia.rotas import rotas as rotas_da_ia
from criarce.ia.sugestoes import abrir_servico
from criarce.jornada.rotas import rotas as rotas_da_jornada
from criarce.lista.precos import ServicoDePrecos
from criarce.lista.rotas import rotas as rotas_da_lista
from criarce.login.conta import rotas as rotas_da_conta
from criarce.login.rotas import rotas as rotas_de_login
from criarce.mentor.rotas import rotas as rotas_do_mentor
from criarce.planos.rotas import rotas as rotas_de_planos
from criarce.portfolio import rotas as rotas_da_entrada

log = logging.getLogger("criarce")

_PADRAO = {404: "Não encontrado.", 405: "Método não permitido."}


def _erro(status: int, mensagem: str, headers: Mapping[str, str] | None = None) -> JSONResponse:
    return JSONResponse({"erro": mensagem}, status_code=status, headers=headers)


def _falha_inesperada() -> JSONResponse:
    return _erro(500, "Não foi possível concluir a operação. Tente novamente em instantes.")


async def _banco_indisponivel(_: Request, erro: Exception) -> JSONResponse:
    log.error("Banco de dados indisponível %s", sem_mensagem(erro))
    return _erro(503, "Banco de dados indisponível. Tente novamente em instantes.")


async def _conta_inativa(_: Request, __: Exception) -> JSONResponse:
    return _erro(403, "Esta conta não está ativa.")


# O tipo mudou depois de conferido na entrada do pedido: a mesma resposta de `dependencias`.
async def _outro_tipo(_: Request, __: Exception) -> JSONResponse:
    return _erro(403, "Sua conta não tem acesso a esta área.")


async def _chave_mestra(_: Request, erro: Exception) -> JSONResponse:
    log.error("Chave mestra recusada %s", sem_mensagem(erro))
    return _falha_inesperada()


async def _idempotencia(_: Request, erro: Exception) -> JSONResponse:
    assert isinstance(erro, IdempotenciaError)
    return _erro(erro.status, str(erro), {"Retry-After": str(erro.esperar_s)} if erro.esperar_s is not None else None)


async def _conflito(_: Request, erro: Exception) -> JSONResponse:
    assert isinstance(erro, Conflito)
    return JSONResponse({"erro": str(erro), "motivo": erro.motivo}, 409)


async def _convite_nao_encontrado(_: Request, __: Exception) -> JSONResponse:
    return _erro(404, "Convite não encontrado.")


async def _nao_encontrado(_: Request, erro: Exception) -> JSONResponse:
    return _erro(404, str(erro))


async def _nome_invalido(_: Request, __: Exception) -> JSONResponse:
    return _erro(400, "Informe seu nome, com até 120 caracteres.")


async def _so_representante(_: Request, __: Exception) -> JSONResponse:
    return _erro(403, "Só a pessoa representante pode fazer isso.")


async def _sem_vinculo(_: Request, __: Exception) -> JSONResponse:
    return _erro(403, "Sua conta não tem acesso a esta startup.")


async def _campo_invalido(_: Request, erro: Exception) -> JSONResponse:
    assert isinstance(erro, CampoInvalido)
    return JSONResponse({"erro": str(erro), "campo": erro.campo}, 400)


async def _limite_de_envios(_: Request, erro: Exception) -> JSONResponse:
    assert isinstance(erro, LimiteDeEnvios)
    return _erro(429, str(erro), {"Retry-After": str(erro.esperar_s)})


# As rotas tratam o corpo inválido: aqui é o plano ou a jornada já gravados que não conferem, e o erro cita o conteúdo.
async def _conteudo_fora_do_formato(_: Request, erro: Exception) -> JSONResponse:
    log.error("Conteúdo gravado fora do formato %s", sem_mensagem(erro))
    return _falha_inesperada()


# O detalhe do FastAPI repete o valor recebido.
async def _pedido_invalido(_: Request, __: Exception) -> JSONResponse:
    return _erro(400, "Pedido inválido.")


async def _http(_: Request, erro: Exception) -> JSONResponse:
    assert isinstance(erro, HTTPException)
    # Corpo que nem chega a ser lido, como UTF-8 inválido: o FastAPI responde em inglês.
    if erro.detail == "There was an error parsing the body":
        return _erro(400, "Pedido inválido.")
    padrao = erro.detail == HTTPStatus(erro.status_code).phrase
    mensagem = _PADRAO.get(erro.status_code, erro.detail) if padrao else erro.detail
    return _erro(erro.status_code, mensagem, erro.headers)


# Middleware, e não tratador de `Exception`: este relança o erro, e o servidor registraria a mensagem e a pilha.
async def _inesperado(request: Request, seguir: Callable[[Request], Awaitable[Response]]) -> Response:
    try:
        resposta = await seguir(request)
    except Exception as erro:  # noqa: BLE001
        log.error("Erro inesperado %s", sem_mensagem(erro))
        resposta = _falha_inesperada()
    # Nada daqui pode ficar em cache, nem os erros.
    resposta.headers["Cache-Control"] = "no-store"
    return resposta


def criar_app(config: Config | None = None) -> FastAPI:
    ajustes = config or ler_config()

    @asynccontextmanager
    async def ciclo(app: FastAPI) -> AsyncIterator[None]:
        async with (
            criar_pool(ajustes) as pool,
            httpx.AsyncClient(timeout=8) as http,
            abrir_servico(ajustes.ia) as sugestoes,
        ):
            app.state.pool = pool
            app.state.http = http
            app.state.sugestoes = sugestoes
            chave = ajustes.ia.serper_api_key if ajustes.ia else None
            app.state.precos = ServicoDePrecos(sugestoes.llm, sugestoes.modelo, chave) if sugestoes and chave else None
            login = ajustes.login
            avisos = asyncio.create_task(vigiar(pool, http, login), name="avisos") if login and login.avisos else None
            try:
                yield
            finally:
                if avisos:
                    avisos.cancel()
                    with suppress(asyncio.CancelledError):
                        await avisos

    fora_de_producao = not ajustes.producao
    app = FastAPI(
        lifespan=ciclo,
        # O redirecionamento da barra no fim usaria o Host do pedido e repetiria a consulta, com o `code` do Google.
        redirect_slashes=False,
        docs_url="/docs" if fora_de_producao else None,
        redoc_url="/redoc" if fora_de_producao else None,
        openapi_url="/openapi.json" if fora_de_producao else None,
    )
    app.state.config = ajustes
    app.middleware("http")(_inesperado)
    app.add_exception_handler(BancoIndisponivel, _banco_indisponivel)
    app.add_exception_handler(ContaInativaError, _conta_inativa)
    app.add_exception_handler(ContaDeOutroTipo, _outro_tipo)
    app.add_exception_handler(ChaveMestraError, _chave_mestra)
    app.add_exception_handler(IdempotenciaError, _idempotencia)
    app.add_exception_handler(Conflito, _conflito)
    app.add_exception_handler(ConviteNaoEncontrado, _convite_nao_encontrado)
    app.add_exception_handler(NaoEncontrado, _nao_encontrado)
    app.add_exception_handler(NomeInvalido, _nome_invalido)
    app.add_exception_handler(SoRepresentante, _so_representante)
    app.add_exception_handler(SemVinculo, _sem_vinculo)
    app.add_exception_handler(CampoInvalido, _campo_invalido)
    app.add_exception_handler(LimiteDeEnvios, _limite_de_envios)
    app.add_exception_handler(ValidationError, _conteudo_fora_do_formato)
    app.add_exception_handler(RequestValidationError, _pedido_invalido)
    app.add_exception_handler(HTTPException, _http)

    app.include_router(rotas_de_login)
    app.include_router(rotas_da_conta)
    app.include_router(rotas_dos_convites)
    app.include_router(rotas_da_equipe)
    app.include_router(rotas_da_administracao)
    app.include_router(rotas_do_mentor)
    app.include_router(rotas_de_planos)
    # Antes dos documentos: `lista` não é um dos tipos de `/api/documentos/{tipo}`.
    app.include_router(rotas_da_lista)
    app.include_router(rotas_dos_documentos)
    app.include_router(rotas_da_jornada)
    app.include_router(rotas_da_ia)
    app.include_router(rotas_da_entrada)

    @app.get("/api/health")
    async def health() -> dict[str, bool | str]:
        return {"ok": True, "instancia": socket.gethostname()}

    return app
