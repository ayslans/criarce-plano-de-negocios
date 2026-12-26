"""Rotas do assistente de IA: consentimento e sugestões para uma seção do plano ou de um dos dois documentos."""

import asyncio
import logging
from typing import Annotated, Self

from fastapi import APIRouter, HTTPException, Request
from openai import OpenAIError
from pydantic import BaseModel, BeforeValidator, Field, StrictInt, ValidationError, model_validator

from criarce.documentos.rotas import exigir_tipo_de_texto
from criarce.erros import JsonInvalido
from criarce.ia.consentimento import consentiu, registrar_consentimento, revogar_consentimento
from criarce.ia.contexto import CATALOGO, DOCUMENTOS, VERSAO_CONSENTIMENTO, montar_pedido, montar_pedido_do_documento
from criarce.ia.limite import reservar_pedido
from criarce.ia.sugestoes import PedidoSugestao, RespostaInvalida, RespostaSugestao, ServicoSugestoes, sem_surrogate
from criarce.login.dependencias import AcessoAtual, AcessoIa, AcessoStartup
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.rotas import chaves_do_app
from criarce.planos.schema import ler_json

log = logging.getLogger("criarce")

rotas = APIRouter()

# Menor que os 60 s do Nginx, para a resposta de falha ser a da API.
_TEMPO_TOTAL_S = 55.0


class Estado(BaseModel):
    disponivel: bool
    consentido: bool


class _Aceite(BaseModel):
    versao: StrictInt


type _Texto = Annotated[str, BeforeValidator(sem_surrogate), Field(max_length=20_000)]
type _Textos = Annotated[list[_Texto], Field(max_length=30)]


class _PedidoDaTela(BaseModel):
    bloco: str
    rascunho: Annotated[dict[str, _Textos], Field(max_length=20)]

    @model_validator(mode="after")
    def _so_o_que_o_catalogo_permite(self) -> Self:
        bloco = CATALOGO.get(self.bloco)
        if not bloco or not self.rascunho.keys() <= {campo.id for campo in bloco.campos}:
            raise ValueError("bloco ou campo desconhecido")
        return self


class _PedidoDoDocumento(BaseModel):
    secao: str
    texto: _Texto


async def _ler[T: BaseModel](request: Request, modelo: type[T]) -> T:
    try:
        return modelo.model_validate(ler_json(await request.body()))
    except (JsonInvalido, ValidationError):
        # Sem a causa: o erro do Pydantic cita o texto recebido.
        raise HTTPException(400, "Pedido inválido.") from None


def _servico(request: Request) -> ServicoSugestoes | None:
    return request.app.state.sugestoes  # type: ignore[no-any-return]


# O consentimento e o limite são de uma pessoa: sem login, não há assistente.
def _exigir(request: Request, acesso: Acesso | None) -> tuple[ServicoSugestoes, Acesso]:
    servico = _servico(request)
    if not servico or not acesso:
        raise HTTPException(404, "Assistente indisponível.")
    return servico, acesso


# Para o mentor, o assistente é a pesquisa de preços, que também precisa da chave do Serper.
def _disponivel(request: Request, acesso: Acesso) -> bool:
    return bool(request.app.state.precos if acesso.tipo == "mentor" else _servico(request))


@rotas.get("/api/assistente")
async def consultar(request: Request, acesso: AcessoIa) -> Estado:
    if not acesso:
        return Estado(disponivel=False, consentido=False)
    consentido = await consentiu(request.app.state.pool, acesso.usuario_id)
    return Estado(disponivel=_disponivel(request, acesso), consentido=consentido)


@rotas.post("/api/assistente")
async def consentir(request: Request, acesso: AcessoIa) -> Estado:
    if not acesso or not _disponivel(request, acesso):
        raise HTTPException(404, "Assistente indisponível.")
    if (await _ler(request, _Aceite)).versao != VERSAO_CONSENTIMENTO:
        raise HTTPException(400, "Pedido inválido.")
    await registrar_consentimento(request.app.state.pool, acesso.usuario_id)
    return Estado(disponivel=True, consentido=True)


# Vale mesmo com a IA desligada: retirar o consentimento precisa ser sempre possível.
@rotas.delete("/api/assistente")
async def retirar(request: Request, acesso: AcessoAtual) -> Estado:
    if acesso:
        await revogar_consentimento(request.app.state.pool, acesso.usuario_id)
    return Estado(disponivel=acesso is not None and _disponivel(request, acesso), consentido=False)


async def _exigir_consentimento(request: Request, pessoa: Acesso) -> None:
    if not await consentiu(request.app.state.pool, pessoa.usuario_id):
        raise HTTPException(403, "Autorize o uso da IA para continuar.")


async def _gerar(
    request: Request, servico: ServicoSugestoes, pessoa: Acesso, pedido: PedidoSugestao, onde: str
) -> RespostaSugestao:
    esperar_s = await reservar_pedido(request.app.state.pool, pessoa.usuario_id, onde)
    if esperar_s is not None:
        raise HTTPException(
            429,
            "Você chegou ao limite de sugestões desta hora. Tente novamente mais tarde.",
            {"Retry-After": str(esperar_s)},
        )

    # Daqui em diante, nenhuma conexão do banco do app fica presa: a IA pode levar dezenas de segundos.
    try:
        async with asyncio.timeout(_TEMPO_TOTAL_S):
            return await servico.sugerir(pedido)
    except (OpenAIError, RespostaInvalida, TimeoutError) as erro:
        # A mensagem do erro pode citar o texto enviado: só o nome e o status vão para o log.
        log.error(
            "Sugestão da IA falhou %s", {"name": type(erro).__name__, "status": getattr(erro, "status_code", None)}
        )
        raise HTTPException(502, "Não foi possível gerar sugestões agora. Seu texto não foi alterado.") from None


@rotas.post("/api/plans/{plano_id}/sugestoes")
async def sugerir(plano_id: str, request: Request, acesso: AcessoStartup) -> RespostaSugestao:
    servico, pessoa = _exigir(request, acesso)
    da_tela = await _ler(request, _PedidoDaTela)
    await _exigir_consentimento(request, pessoa)
    lido = await RepositorioPlanos(request.app.state.pool, chaves_do_app(request.app), pessoa).obter(plano_id)
    if not lido:
        raise HTTPException(404, "Plano não encontrado")
    pedido = montar_pedido(da_tela.bloco, da_tela.rascunho, lido.plano.sumario)
    if not pedido:
        raise HTTPException(422, "Escreva primeiro o Resumo do negócio, na etapa Sumário.")
    return await _gerar(request, servico, pessoa, pedido, da_tela.bloco)


@rotas.post("/api/documentos/{tipo}/sugestoes")
async def sugerir_no_documento(tipo: str, request: Request, acesso: AcessoStartup) -> RespostaSugestao:
    servico, pessoa = _exigir(request, acesso)
    conhecido = exigir_tipo_de_texto(tipo)
    da_tela = await _ler(request, _PedidoDoDocumento)
    if da_tela.secao not in DOCUMENTOS[conhecido]:
        raise HTTPException(400, "Pedido inválido.")
    await _exigir_consentimento(request, pessoa)
    sumario = await RepositorioPlanos(request.app.state.pool, chaves_do_app(request.app), pessoa).sumario()
    pedido = montar_pedido_do_documento(conhecido, da_tela.secao, da_tela.texto, sumario)
    if not pedido:
        raise HTTPException(422, "Escreva primeiro o Resumo do negócio, no Plano de Negócios.")
    return await _gerar(request, servico, pessoa, pedido, f"{conhecido}.{da_tela.secao}")
