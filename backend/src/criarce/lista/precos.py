"""A pesquisa de preços de um item da lista: cada camada grava o seu JSON, e nenhuma espera com conexão presa."""

import asyncio
import logging
from dataclasses import dataclass, field

import httpx
from fastapi import HTTPException
from openai import AsyncOpenAI, OpenAIError

from criarce.banco import Pool
from criarce.erros import NaoEncontrado
from criarce.ia.consentimento import consentiu
from criarce.ia.limite import reservar_pedido
from criarce.ia.sugestoes import RespostaInvalida
from criarce.idempotencia import Pedido, ja_gravado
from criarce.lista.pedido import Informado
from criarce.lista.pesquisa import pesquisar, preparar
from criarce.lista.repositorio import ItemDaLista, gravar_pedido, gravar_resultado, informado_de, ler_do_mentor
from criarce.lista.serper import FalhaDaPesquisa
from criarce.login.sessoes import Acesso
from criarce.seguranca.conta import Conta

log = logging.getLogger("criarce")

# Menor que os 60 s do Nginx, para a resposta de falha ser a da API.
_TEMPO_TOTAL_S = 55.0
_MAX_POR_HORA = 60


@dataclass(frozen=True)
class ServicoDePrecos:
    """Só existe com as duas chaves, a da OpenAI e a do Serper."""

    llm: AsyncOpenAI
    modelo: str
    chave: str = field(repr=False)


async def pesquisar_item(
    pool: Pool,
    http: httpx.AsyncClient,
    servico: ServicoDePrecos,
    conta: Conta,
    acesso: Acesso,
    item_id: str,
    chave: str,
) -> None:
    """`conta` é a da equipe, aberta pelo mentor. Repetir com a mesma chave não pesquisa de novo."""
    if not await consentiu(pool, acesso.usuario_id):
        raise HTTPException(403, "Autorize a pesquisa para continuar.")
    pedido_http = Pedido("lista.precos", chave, {"item": item_id})
    if await ja_gravado(pool, conta, pedido_http):
        return
    lista = await ler_do_mentor(pool, conta, acesso.usuario_id)
    item = next((item for item in lista.itens if item.id == item_id), None) if lista else None
    if not item:
        raise NaoEncontrado("Item não encontrado.")
    esperar_s = await reservar_pedido(pool, acesso.usuario_id, "precos", _MAX_POR_HORA, chave)
    if esperar_s is not None:
        raise HTTPException(
            429,
            "Você chegou ao limite de pesquisas desta hora. Tente novamente mais tarde.",
            {"Retry-After": str(esperar_s)},
        )
    try:
        async with asyncio.timeout(_TEMPO_TOTAL_S):
            await _pesquisar(pool, http, servico, conta, acesso, item, pedido_http)
    except (OpenAIError, RespostaInvalida, FalhaDaPesquisa, TimeoutError) as erro:
        # A mensagem do erro pode citar o item: só o nome e o status vão para o log.
        log.error("Pesquisa de preços falhou %s", {"name": type(erro).__name__, "status": _status(erro)})
        raise HTTPException(502, "Não foi possível pesquisar agora. A lista não foi alterada.") from None


async def _pesquisar(
    pool: Pool,
    http: httpx.AsyncClient,
    servico: ServicoDePrecos,
    conta: Conta,
    acesso: Acesso,
    item: ItemDaLista,
    pedido_http: Pedido,
) -> None:
    # O pedido gravado vale para a nova tentativa: qualquer mudança no item o teria retirado.
    pedido, versao = item.pedido, item.pedidoVersao
    if not pedido or not versao:
        pedido = await preparar(servico.llm, servico.modelo, item.id, Informado(**informado_de(item)))
        versao = await gravar_pedido(pool, conta, acesso.usuario_id, pedido, pedido_http.chave)
    resultado = await pesquisar(servico.llm, servico.modelo, http, servico.chave, pedido, versao)
    await gravar_resultado(pool, conta, acesso.usuario_id, pedido, resultado, pedido_http)


def _status(erro: Exception) -> object:
    # A `FalhaDaPesquisa` traz só o status ou o nome do erro na mensagem.
    return str(erro) if isinstance(erro, FalhaDaPesquisa) else getattr(erro, "status_code", None)
