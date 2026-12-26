"""Rotas `/api/jornada`."""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import ValidationError

from criarce.erros import JsonInvalido
from criarce.jornada.avanco import ler_avanco
from criarce.jornada.repositorio import RepositorioJornada
from criarce.jornada.schema import Jornada
from criarce.login.dependencias import AcessoStartup
from criarce.login.sessoes import Acesso
from criarce.planos.rotas import chaves_do_app, resposta_json
from criarce.planos.schema import ler_json

rotas = APIRouter()


def _repositorio(request: Request, acesso: Acesso | None) -> RepositorioJornada:
    return RepositorioJornada(request.app.state.pool, chaves_do_app(request.app), acesso)


@rotas.get("/api/jornada")
async def ler(request: Request, acesso: AcessoStartup) -> Response:
    repo = _repositorio(request, acesso)
    lida = await repo.ler()
    return resposta_json(
        {
            "jornada": lida.jornada and lida.jornada.model_dump(),
            "nomeSugerido": await repo.nome_sugerido(),
            "equipe": lida.equipe and lida.equipe.model_dump(),
        }
    )


@rotas.get("/api/jornada/avanco")
async def avanco(request: Request, acesso: AcessoStartup) -> Response:
    lido = await ler_avanco(request.app.state.pool, chaves_do_app(request.app), acesso)
    return resposta_json(lido.model_dump(mode="json"))


@rotas.put("/api/jornada")
async def gravar(request: Request, acesso: AcessoStartup) -> Response:
    try:
        jornada = Jornada.model_validate(ler_json(await request.body()))
    except (JsonInvalido, ValidationError):
        # Sem a causa: o erro do Pydantic cita o texto recebido.
        raise HTTPException(400, "Pedido inválido.") from None
    return resposta_json((await _repositorio(request, acesso).gravar(jornada)).model_dump())
