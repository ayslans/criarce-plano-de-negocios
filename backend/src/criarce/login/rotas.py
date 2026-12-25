"""Rotas `/auth/*`: Google, código por e-mail, senha, saída e troca do cookie pelo Bearer."""

import hmac
import logging
import re
import time
import unicodedata
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import AfterValidator, BaseModel, ValidationError

from criarce.banco import Pool
from criarce.config import ConfigLogin
from criarce.erros import BancoIndisponivel, JsonInvalido, sem_mensagem
from criarce.login.bearer import VALIDADE_TOKEN_S, emitir_token
from criarce.login.codigos import consumir_codigo, criar_codigo, descartar_codigo
from criarce.login.cookies import VALIDADE_OAUTH_S, DadosOAuth, abrir, assinar, ler_cookie, montar_cookie
from criarce.login.cripto import hash_token
from criarce.login.dependencias import exigir_origem, exigir_sessao, origem_do_app
from criarce.login.email import enviar_codigo
from criarce.login.google import (
    CodigoInvalido,
    EmailNaoVerificado,
    GoogleIndisponivel,
    gerar_pkce,
    gerar_state,
    sem_surrogate,
    trocar_codigo,
    url_de_autorizacao,
)
from criarce.login.senhas import conferir_senha, gravar_senha
from criarce.login.sessoes import VALIDADE_SESSAO_S, Tipo, criar_sessao, encerrar_sessao
from criarce.login.usuarios import ContaEmConflito, gravar_login_email, gravar_login_google, tipo_do_usuario
from criarce.planos.schema import ler_json
from criarce.seguranca.canonico import ESPACOS_JS

log = logging.getLogger("criarce")
rotas = APIRouter()

# A expressão do `z.email()`, usada pela interface.
_EMAIL = re.compile(
    r"(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}"
)


def _email(valor: str) -> str:
    email = valor.strip(ESPACOS_JS).lower()
    if len(email) > 255 or not _EMAIL.fullmatch(email):
        raise ValueError("e-mail inválido")
    return email


# Espaços são aceitos: o código colado pode vir com eles.
def _codigo(valor: str) -> str:
    codigo = re.sub(f"[{ESPACOS_JS}]", "", valor)
    if not re.fullmatch("[0-9]{6}", codigo):
        raise ValueError("código inválido")
    return codigo


# O limite vale para o texto digitado, antes do NFKC.
def _senha(valor: str, minimo: int = 1) -> str:
    if not minimo <= len(valor) <= 128:
        raise ValueError("senha inválida")
    return unicodedata.normalize("NFKC", sem_surrogate(valor))


type Email = Annotated[str, AfterValidator(_email)]


class PedidoDeCodigo(BaseModel):
    email: Email


class PedidoDeVerificacao(BaseModel):
    email: Email
    codigo: Annotated[str, AfterValidator(_codigo)]
    # Presente quando a pessoa está criando ou trocando a senha. O padrão não é validado.
    senha: Annotated[str, AfterValidator(lambda senha: _senha(senha, 8))] = ""


class PedidoComSenha(BaseModel):
    email: Email
    senha: Annotated[str, AfterValidator(_senha)]


def _erro(status: int, mensagem: str) -> JSONResponse:
    return JSONResponse({"erro": mensagem}, status_code=status)


def _redirecionar(destino: str) -> Response:
    return Response(status_code=302, headers={"Location": destino})


def _pagina(status: int, mensagem: str, entrada: str = "/entrar") -> HTMLResponse:
    return HTMLResponse(
        '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width"><title>Entrar</title></head>'
        f'<body><p>{mensagem}</p><p><a href="{entrada}">Voltar para a entrada</a></p></body></html>',
        status,
    )


async def _abrir_sessao(resposta: Response, pool: Pool, usuario_id: UUID, seguro: bool) -> Response:
    token = await criar_sessao(pool, usuario_id)
    resposta.headers.append("Set-Cookie", montar_cookie("sessao", token, max_age=VALIDADE_SESSAO_S, seguro=seguro))
    return resposta


# Google

# A tela de cada `destino`. Todo redirecionamento sai destas listas, e nunca do texto recebido.
_ENTRADAS = {"": "/entrar", "mentor": "/entrar/mentor", "convite": "/convite"}
_AREAS: dict[Tipo, str] = {"startup": "/jornada", "mentor": "/mentor", "criarce": "/administracao"}


@rotas.get("/auth/google")
async def iniciar_google(request: Request) -> Response:
    login: ConfigLogin | None = request.app.state.config.login
    if not login:
        return _redirecionar("/jornada")
    state = gerar_state()
    verifier, challenge = gerar_pkce()
    resposta = _redirecionar(url_de_autorizacao(login, state, challenge))
    destino = _parametro(request, "destino")
    dados = DadosOAuth(state, verifier, destino if destino in _ENTRADAS else "")
    valor = assinar(dados, login.segredo_sessao, time.time())
    resposta.headers["Set-Cookie"] = montar_cookie("oauth", valor, max_age=VALIDADE_OAUTH_S, seguro=login.cookie_seguro)
    return resposta


# O primeiro valor, como no `URLSearchParams`: `query_params.get` ficaria com o último.
def _parametro(request: Request, nome: str) -> str:
    return next(iter(request.query_params.getlist(nome)), "")


async def _concluir_google(request: Request, login: ConfigLogin, guardado: DadosOAuth) -> Response:
    origem = origem_do_app(login.app_url)
    entrada = _ENTRADAS.get(guardado.destino, "/entrar")

    def ao_login(erro: str) -> Response:
        return _redirecionar(f"{origem}{entrada}?erro={erro}")

    erro_do_google = _parametro(request, "error")
    if erro_do_google:
        return ao_login("cancelado" if erro_do_google == "access_denied" else "tente-novamente")
    code = _parametro(request, "code")
    if not code:
        return _pagina(403, "Não foi possível confirmar este login. Comece de novo pela tela de entrada.", entrada)

    pool: Pool = request.app.state.pool
    try:
        dados = await trocar_codigo(request.app.state.http, login, code, guardado.verifier)
        usuario_id = await gravar_login_google(pool, dados)
        # Só o convite tem volta própria: a tela usada para entrar não muda o destino da conta.
        tela = entrada if guardado.destino == "convite" else _AREAS[await tipo_do_usuario(pool, usuario_id)]
        return await _abrir_sessao(_redirecionar(f"{origem}{tela}"), pool, usuario_id, login.cookie_seguro)
    except CodigoInvalido:
        return ao_login("tente-novamente")
    except EmailNaoVerificado:
        return ao_login("email")
    except ContaEmConflito:
        return ao_login("conta")
    except GoogleIndisponivel as erro:
        log.error("%s", erro)
        return _pagina(502, "O Google não respondeu como esperado. Tente entrar de novo em instantes.", entrada)
    except BancoIndisponivel as erro:
        log.error("Banco de dados indisponível %s", sem_mensagem(erro))
        return _pagina(503, "O sistema está indisponível no momento. Tente entrar de novo em instantes.", entrada)
    except Exception as erro:  # noqa: BLE001
        log.error("Erro inesperado no login %s", sem_mensagem(erro))
        return _pagina(500, "Não foi possível concluir o login. Tente entrar de novo em instantes.", entrada)


@rotas.get("/auth/google/callback")
async def voltar_do_google(request: Request) -> Response:
    login: ConfigLogin | None = request.app.state.config.login
    if not login:
        return Response(status_code=404)
    seguro = login.cookie_seguro
    guardado = abrir(ler_cookie(request, "oauth", seguro), login.segredo_sessao, time.time())
    # Sem state válido a requisição não pertence ao login em andamento, nem mesmo um `?error=`:
    # o cookie temporário fica, para que um link de outra página não derrube esse login.
    state = _parametro(request, "state")
    if not guardado or not hmac.compare_digest(state.encode(), guardado.state.encode()):
        return _pagina(403, "Não foi possível confirmar este login. Comece de novo pela tela de entrada.")

    resposta = await _concluir_google(request, login, guardado)
    # `code` e `state` são de uso único: depois de conferidos, o cookie temporário é apagado.
    resposta.headers.append("Set-Cookie", montar_cookie("oauth", "", max_age=0, seguro=seguro))
    return resposta


# Sessão


@rotas.post("/auth/logout")
async def sair(request: Request) -> Response:
    login: ConfigLogin | None = request.app.state.config.login
    saida = Response(status_code=204)
    if not login:
        return saida
    exigir_origem(request, login)
    token = ler_cookie(request, "sessao", login.cookie_seguro)
    if not token:
        return saida
    # O cookie só sai depois da sessão: se o banco falhar, o erro o mantém e a pessoa pode tentar de novo.
    try:
        await encerrar_sessao(request.app.state.pool, token)
    except BancoIndisponivel:
        raise
    except Exception as erro:  # noqa: BLE001
        log.error("Erro inesperado no logout %s", sem_mensagem(erro))
        return _erro(500, "Não foi possível sair. Tente novamente em instantes.")
    saida.headers["Set-Cookie"] = montar_cookie("sessao", "", max_age=0, seguro=login.cookie_seguro)
    return saida


@rotas.post("/auth/token")
async def trocar_por_bearer(request: Request) -> Response:
    login: ConfigLogin | None = request.app.state.config.login
    if not login:
        return Response(status_code=204)
    exigir_origem(request, login)
    cookie = ler_cookie(request, "sessao", login.cookie_seguro)
    acesso = await exigir_sessao(request, hash_token(cookie) if cookie else None)
    token = emitir_token(acesso, login.segredo_sessao, datetime.now(UTC))
    # A interface compara `conta` entre renovações: o cookie pode ter passado a outra pessoa.
    conta = str(acesso.usuario_id)
    return JSONResponse({"access_token": token, "token_type": "bearer", "expires_in": VALIDADE_TOKEN_S, "conta": conta})


# E-mail e senha


# Só com a chave do Resend as rotas da entrada por e-mail existem.
def _login_por_email(request: Request) -> tuple[ConfigLogin, str] | None:
    login: ConfigLogin | None = request.app.state.config.login
    if not login or not login.resend_api_key:
        return None
    exigir_origem(request, login)
    return login, login.resend_api_key


async def ler_corpo[T: BaseModel](request: Request, modelo: type[T], erro: str) -> T:
    try:
        return modelo.model_validate(ler_json(await request.body()))
    except (ValidationError, JsonInvalido):
        raise HTTPException(400, erro) from None


# Aqui o limite é por e-mail; o limite por IP destas rotas fica em docker/nginx.conf.
@rotas.post("/auth/email")
async def pedir_codigo(request: Request) -> Response:
    config = _login_por_email(request)
    if not config:
        return Response(status_code=404)
    login, chave = config
    email = (await ler_corpo(request, PedidoDeCodigo, "Informe um e-mail válido.")).email
    pool: Pool = request.app.state.pool
    codigo = await criar_codigo(pool, email, login.segredo_sessao)
    if not codigo:
        return _erro(429, "Já enviamos um código há pouco. Aguarde alguns minutos antes de pedir outro.")
    if await enviar_codigo(request.app.state.http, chave, login.resend_from, email, codigo):
        return Response(status_code=204)

    await descartar_codigo(pool, email, codigo, login.segredo_sessao)
    # 500, e não 502: o Nginx contaria o 502 como falha da réplica e a tiraria do balanceamento.
    return _erro(500, "Não foi possível enviar o código. Tente novamente em instantes.")


@rotas.post("/auth/email/verificar")
async def verificar_codigo(request: Request) -> Response:
    config = _login_por_email(request)
    if not config:
        return Response(status_code=404)
    login, _ = config
    formato = "Informe os 6 números do código e, se for criar uma senha, use de 8 a 128 caracteres."
    dados = await ler_corpo(request, PedidoDeVerificacao, formato)
    pool: Pool = request.app.state.pool
    if not await consumir_codigo(pool, dados.email, dados.codigo, login.segredo_sessao):
        return _erro(400, "Código incorreto ou expirado. Confira os números ou peça um novo código.")

    usuario_id = await gravar_login_email(pool, dados.email)
    if dados.senha:
        await gravar_senha(pool, usuario_id, dados.senha)
    return await _abrir_sessao(Response(status_code=204), pool, usuario_id, login.cookie_seguro)


@rotas.post("/auth/senha")
async def entrar_com_senha(request: Request) -> Response:
    config = _login_por_email(request)
    if not config:
        return Response(status_code=404)
    login, _ = config
    dados = await ler_corpo(request, PedidoComSenha, "Informe um e-mail válido e a senha.")
    pool: Pool = request.app.state.pool
    usuario_id = await conferir_senha(pool, dados.email, dados.senha)
    if usuario_id:
        return await _abrir_sessao(Response(status_code=204), pool, usuario_id, login.cookie_seguro)
    # Uma resposta só para senha errada, conta inexistente, conta sem senha e excesso de tentativas:
    # não revela quem tem conta.
    return _erro(401, "E-mail ou senha incorretos. Depois de 10 tentativas, aguarde 15 minutos ou entre com um código.")
