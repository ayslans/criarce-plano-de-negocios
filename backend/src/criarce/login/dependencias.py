"""Conferência de origem e de sessão, e a dependência das rotas que exigem login."""

import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Annotated

import httpx
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from criarce.config import ConfigLogin
from criarce.erros import BancoIndisponivel, ContaInativaError, sem_mensagem
from criarce.login.bearer import ler_token
from criarce.login.sessoes import Acesso, Tipo, acesso_da_sessao

log = logging.getLogger("criarce")


# O httpx normaliza como o navegador: minúsculas, sem a porta padrão e com o domínio em ASCII.
def origem_do_app(app_url: str) -> str:
    url = httpx.URL(app_url)
    return f"{url.scheme}://{url.netloc.decode()}"


# O SameSite=Lax barra outros sites, mas não um subdomínio irmão. Toda escrita precisa vir da origem do app:
# os navegadores sempre mandam Origin em POST, PATCH e DELETE, então a ausência também é recusada.
def exigir_origem(request: Request, login: ConfigLogin) -> None:
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    if request.headers.getlist("origin") != [origem_do_app(login.app_url)]:
        raise HTTPException(403, "Origem não permitida.")


def _entre() -> HTTPException:
    return HTTPException(401, "Entre para continuar.", {"WWW-Authenticate": "Bearer"})


async def exigir_sessao(request: Request, sessao_hash: str | None) -> Acesso:
    if not sessao_hash:
        raise _entre()
    try:
        acesso = await acesso_da_sessao(request.app.state.pool, sessao_hash)
    except BancoIndisponivel:
        raise
    except Exception as erro:  # noqa: BLE001
        log.error("Erro inesperado ao ler a sessão %s", sem_mensagem(erro))
        raise HTTPException(500, "Não foi possível confirmar seu acesso. Tente novamente em instantes.") from None
    if not acesso:
        raise _entre()
    return acesso


async def _acesso_atual(
    request: Request,
    credencial: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))],
) -> Acesso | None:
    login: ConfigLogin | None = request.app.state.config.login
    if not login:
        return None
    exigir_origem(request, login)
    lido = ler_token(credencial.credentials, login.segredo_sessao, datetime.now(UTC)) if credencial else None
    # A sessão é conferida a cada pedido: sair invalida o token na hora.
    acesso = await exigir_sessao(request, lido.sessao_hash if lido else None)
    # O token não leva o tipo: só pessoa e sessão são comparadas, e vale o que acabou de vir do banco.
    if not lido or (acesso.usuario_id, acesso.sessao_hash) != (lido.usuario_id, lido.sessao_hash):
        raise _entre()
    return acesso


# None só existe com o login desativado. Qualquer tipo, inclusive encerrado: só /api/conta, /api/convites
# e a retirada do consentimento de IA (DELETE /api/assistente).
AcessoAtual = Annotated[Acesso | None, Depends(_acesso_atual)]


def _conferir(acesso: Acesso, *tipos: Tipo) -> Acesso:
    if acesso.encerrado:
        raise ContaInativaError
    if acesso.tipo not in tipos:
        raise HTTPException(403, "Sua conta não tem acesso a esta área.")
    return acesso


# Sem login, a única conta é a local, de startup.
async def _acesso_startup(acesso: AcessoAtual) -> Acesso | None:
    return _conferir(acesso, "startup") if acesso else None


# A startup pede sugestões de texto, e o mentor, a pesquisa de preços.
async def _acesso_a_ia(acesso: AcessoAtual) -> Acesso | None:
    return _conferir(acesso, "startup", "mentor") if acesso else None


# Sem login, as áreas de mentor e do CriarCE não existem.
def _so(tipo: Tipo) -> Callable[[Acesso | None], Awaitable[Acesso]]:
    async def exigir(acesso: AcessoAtual) -> Acesso:
        if not acesso:
            raise HTTPException(404)
        return _conferir(acesso, tipo)

    return exigir


AcessoStartup = Annotated[Acesso | None, Depends(_acesso_startup)]
AcessoIa = Annotated[Acesso | None, Depends(_acesso_a_ia)]
AcessoMentor = Annotated[Acesso, Depends(_so("mentor"))]
AcessoCriarce = Annotated[Acesso, Depends(_so("criarce"))]
