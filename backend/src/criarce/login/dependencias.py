"""Conferência de origem e de sessão, e a dependência das rotas que exigem login."""

import logging
from datetime import UTC, datetime
from typing import Annotated

import httpx
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from criarce.config import ConfigLogin
from criarce.erros import BancoIndisponivel, sem_mensagem
from criarce.login.bearer import ler_token
from criarce.login.sessoes import Acesso, acesso_da_sessao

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
    if acesso != lido:
        raise _entre()
    return acesso


# None só existe com o login desativado.
AcessoAtual = Annotated[Acesso | None, Depends(_acesso_atual)]
