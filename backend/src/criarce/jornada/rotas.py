"""Rotas `/api/jornada`."""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import ValidationError

from criarce.erros import JsonInvalido
from criarce.jornada.repositorio import RepositorioJornada
from criarce.jornada.schema import Jornada
from criarce.login.dependencias import AcessoStartup
from criarce.login.sessoes import Acesso
from criarce.planos.rotas import chaves_do_app
from criarce.planos.schema import ler_json
from criarce.seguranca.canonico import json_js

rotas = APIRouter()


def _json(conteudo: object) -> Response:
    return Response(json_js(conteudo), media_type="application/json")


def _repositorio(request: Request, acesso: Acesso | None) -> RepositorioJornada:
    return RepositorioJornada(request.app.state.pool, chaves_do_app(request.app), acesso)


@rotas.get("/api/jornada")
async def ler(request: Request, acesso: AcessoStartup) -> Response:
    repo = _repositorio(request, acesso)
    lida = await repo.ler()
    return _json(
        {
            "jornada": lida.jornada and lida.jornada.model_dump(),
            "nomeSugerido": await repo.nome_sugerido(),
            "equipe": lida.equipe and lida.equipe.model_dump(),
        }
    )


@rotas.put("/api/jornada")
async def gravar(request: Request, acesso: AcessoStartup) -> Response:
    try:
        jornada = Jornada.model_validate(ler_json(await request.body()))
    except (JsonInvalido, ValidationError):
        # Sem a causa: o erro do Pydantic cita o texto recebido.
        raise HTTPException(400, "Pedido inválido.") from None
    return _json((await _repositorio(request, acesso).gravar(jornada)).model_dump())
