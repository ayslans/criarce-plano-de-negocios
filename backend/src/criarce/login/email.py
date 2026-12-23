"""Envio do código de entrada pelo Resend."""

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


# Devolve se o Resend aceitou o envio. A mensagem de erro dele pode citar e-mails: só nome e status vão para o log.
async def enviar_codigo(http: httpx.AsyncClient, chave: str, remetente: str, email: str, codigo: str) -> bool:
    aviso = (
        f"Ele vale por {VALIDADE_CODIGO_MIN} minutos. Não o compartilhe. "
        "Se você não pediu este código, ignore este e-mail."
    )
    mensagem = {
        "from": remetente,
        "to": email,
        "subject": "Seu código de acesso ao CriarCE",
        "text": f"Seu código de acesso ao CriarCE é {codigo}.\n\n{aviso}",
        "html": "<p>Seu código de acesso ao CriarCE é:</p>"
        f'<p style="font-size:28px;letter-spacing:6px"><strong>{codigo}</strong></p><p>{aviso}</p>',
    }
    try:
        async with asyncio.timeout(_TEMPO_LIMITE_S):
            resposta = await http.post(
                "https://api.resend.com/emails", json=mensagem, headers={"Authorization": f"Bearer {chave}"}
            )
    except Exception as erro:  # noqa: BLE001
        log.error("Falha ao falar com o Resend %s", {"name": type(erro).__name__})
        return False
    if not resposta.is_success:
        detalhe = {"name": _nome_do_erro(resposta), "status": resposta.status_code}
        log.error("O Resend recusou o envio do código %s", detalhe)
    return resposta.is_success
