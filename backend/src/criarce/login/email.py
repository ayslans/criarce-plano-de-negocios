"""Envio de e-mails pelo Resend, entre eles o do código de entrada."""

import asyncio
import logging
import re

import httpx

from criarce.login.codigos import VALIDADE_CODIGO_MIN

log = logging.getLogger("criarce")

_TEMPO_LIMITE_S = 8


def _nome_do_erro(resposta: httpx.Response) -> str | None:
    try:
        nome = resposta.json()["name"]
    except (ValueError, KeyError, TypeError, RecursionError):
        return None
    return nome if isinstance(nome, str) and re.fullmatch("[a-z_]{1,64}", nome) else None


async def pedir_envio(
    http: httpx.AsyncClient,
    chave: str,
    remetente: str,
    para: str,
    assunto: str,
    texto: str,
    html: str,
    chave_idempotencia: str | None = None,
) -> str | None:
    """O código do erro, ou `None` se o Resend aceitou. A mensagem dele pode citar e-mails: só o código sai daqui."""
    mensagem = {"from": remetente, "to": para, "subject": assunto, "text": texto, "html": html}
    cabecalhos = {"Authorization": f"Bearer {chave}"}
    if chave_idempotencia:
        cabecalhos["Idempotency-Key"] = chave_idempotencia
    try:
        async with asyncio.timeout(_TEMPO_LIMITE_S):
            resposta = await http.post("https://api.resend.com/emails", json=mensagem, headers=cabecalhos)
    except Exception as erro:  # noqa: BLE001
        log.error("Falha ao falar com o Resend %s", {"name": type(erro).__name__})
        return type(erro).__name__
    if resposta.is_success:
        return None
    nome = _nome_do_erro(resposta)
    log.error("O Resend recusou o envio do e-mail %s", {"name": nome, "status": resposta.status_code})
    return nome or f"http_{resposta.status_code}"


async def enviar_email(
    http: httpx.AsyncClient, chave: str, remetente: str, para: str, assunto: str, texto: str, html: str
) -> bool:
    return await pedir_envio(http, chave, remetente, para, assunto, texto, html) is None


async def enviar_codigo(http: httpx.AsyncClient, chave: str, remetente: str, email: str, codigo: str) -> bool:
    aviso = (
        f"Ele vale por {VALIDADE_CODIGO_MIN} minutos. Não o compartilhe. "
        "Se você não pediu este código, ignore este e-mail."
    )
    return await enviar_email(
        http,
        chave,
        remetente,
        email,
        "Seu código de acesso ao CriarCE",
        f"Seu código de acesso ao CriarCE é {codigo}.\n\n{aviso}",
        "<p>Seu código de acesso ao CriarCE é:</p>"
        f'<p style="font-size:28px;letter-spacing:6px"><strong>{codigo}</strong></p><p>{aviso}</p>',
    )
