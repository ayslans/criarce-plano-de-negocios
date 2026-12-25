"""Rotas `/api/documentos`: a situação de cada documento da startup, o envio ao mentor e os pareceres."""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from criarce.documentos.pareceres import ler_da_equipe
from criarce.documentos.repositorio import enviar, ler_documento
from criarce.login.dependencias import AcessoStartup
from criarce.login.rotas import ler_corpo
from criarce.login.sessoes import Acesso
from criarce.planos.rotas import chave_idempotencia, chaves_do_app, resposta_json

rotas = APIRouter()

# O ciclo não depende do tipo. Os outros três documentos entram aqui quando existirem no app.
TIPOS = ("plano",)


class PedidoDeEnvio(BaseModel):
    planoId: str
    # Como veio em `Plano-Versao`.
    versao: str


def exigir_tipo(tipo: str) -> str:
    if tipo not in TIPOS:
        raise HTTPException(404, "Documento desconhecido.")
    return tipo


async def _ler(request: Request, acesso: Acesso | None, tipo: str) -> dict[str, object]:
    return (await ler_documento(request.app.state.pool, chaves_do_app(request.app), acesso, tipo)).model_dump()


@rotas.get("/api/documentos")
async def listar(request: Request, acesso: AcessoStartup) -> Response:
    login = request.app.state.config.login
    documentos = [await _ler(request, acesso, tipo) for tipo in TIPOS]
    return resposta_json({"documentos": documentos, "avisoPorEmail": bool(login and login.avisos)})


@rotas.post("/api/documentos/{tipo}/envio")
async def enviar_ao_mentor(tipo: str, request: Request, acesso: AcessoStartup) -> Response:
    exigir_tipo(tipo)
    chave = chave_idempotencia(request)
    pedido = await ler_corpo(request, PedidoDeEnvio, "Pedido inválido.")
    chaves = chaves_do_app(request.app)
    await enviar(request.app.state.pool, chaves, acesso, tipo, pedido.planoId, pedido.versao, chave)
    return resposta_json(await _ler(request, acesso, tipo), 201)


@rotas.get("/api/documentos/{tipo}/pareceres")
async def listar_pareceres(tipo: str, request: Request, acesso: AcessoStartup) -> Response:
    exigir_tipo(tipo)
    pareceres = await ler_da_equipe(request.app.state.pool, chaves_do_app(request.app), acesso, tipo)
    return resposta_json({"pareceres": [parecer.model_dump(mode="json") for parecer in pareceres]})
