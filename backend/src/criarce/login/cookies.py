"""Cookies de sessão e do login em andamento."""

import base64
import hmac
import json
from typing import Literal, NamedTuple

from fastapi import Request

type Cookie = Literal["sessao", "oauth"]

VALIDADE_OAUTH_S = 600


class DadosOAuth(NamedTuple):
    state: str
    verifier: str
    # "", "mentor" ou "convite". Quem redireciona confere de novo: nunca é um endereço.
    destino: str = ""


# Em https o prefixo `__Host-` faz o navegador recusar o cookie vindo de um subdomínio (atributo Domain)
# ou de outro path: ninguém além deste host consegue plantar uma sessão. Em http (só localhost) o prefixo
# exigiria Secure, então o nome fica sem ele.
def nome_do_cookie(cookie: Cookie, seguro: bool) -> str:
    return f"{'__Host-' if seguro else ''}criarce_{cookie}"


# Cabeçalho bruto: `request.cookies` ficaria com o último dos repetidos.
def ler_cookie(request: Request, cookie: Cookie, seguro: bool) -> str | None:
    prefixo = f"{nome_do_cookie(cookie, seguro)}="
    # Só espaço e tab: com outro caractere antes do nome, o navegador não aplica as regras do `__Host-`.
    pares = (par.strip(" \t") for cabecalho in request.headers.getlist("cookie") for par in cabecalho.split(";"))
    achados = [par.removeprefix(prefixo) for par in pares if par.startswith(prefixo)]
    # Dois cookies com o mesmo nome indicam que alguém plantou um deles: nenhum é aceito.
    return achados[0] if len(achados) == 1 else None


# Path=/ é exigido pelo prefixo `__Host-`.
def montar_cookie(cookie: Cookie, valor: str, *, max_age: int, seguro: bool) -> str:
    atributos = f"Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax{'; Secure' if seguro else ''}"
    return f"{nome_do_cookie(cookie, seguro)}={valor}; {atributos}"


def base64url(dados: bytes) -> str:
    return base64.urlsafe_b64encode(dados).rstrip(b"=").decode()


def _assinatura(conteudo: str, segredo: str) -> str:
    return base64url(hmac.digest(segredo.encode(), conteudo.encode(), "sha256"))


# `agora` em segundos; o cookie guarda milissegundos, como o TypeScript.
def assinar(dados: DadosOAuth, segredo: str, agora: float) -> str:
    corpo = {**dados._asdict(), "expira": int((agora + VALIDADE_OAUTH_S) * 1000)}
    conteudo = base64url(json.dumps(corpo, separators=(",", ":")).encode())
    return f"{conteudo}.{_assinatura(conteudo, segredo)}"


def abrir(valor: str | None, segredo: str, agora: float) -> DadosOAuth | None:
    conteudo, _, assinatura = (valor or "").partition(".")
    if not hmac.compare_digest(assinatura.encode(), _assinatura(conteudo, segredo).encode()):
        return None
    # Só chega aqui conteúdo que este servidor assinou.
    corpo = json.loads(base64.urlsafe_b64decode(conteudo + "=" * (-len(conteudo) % 4)))
    if agora * 1000 >= corpo["expira"]:
        return None
    # O cookie de um login iniciado antes da atualização não tem `destino`.
    return DadosOAuth(corpo["state"], corpo["verifier"], corpo.get("destino", ""))
