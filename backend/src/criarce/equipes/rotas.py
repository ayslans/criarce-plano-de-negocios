"""Rotas `/api/equipe`."""

from fastapi import APIRouter, HTTPException, Request, Response

from criarce.equipes.repositorio import criar_equipe, ler_equipe
from criarce.login.dependencias import AcessoStartup
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.rotas import chaves_do_app
from criarce.seguranca.canonico import json_js

rotas = APIRouter()


# Como nas rotas de planos: um surrogate solto no nome quebraria o `JSONResponse`.
def _json(conteudo: object, status: int = 200) -> Response:
    return Response(json_js(conteudo), status, media_type="application/json")


# Sem login, não há equipe.
def _exigir(acesso: Acesso | None) -> Acesso:
    if not acesso:
        raise HTTPException(404)
    return acesso


@rotas.get("/api/equipe")
async def ler(request: Request, acesso: AcessoStartup) -> Response:
    """Sem equipe, os documentos são os que a pessoa levaria a uma. Com equipe, os da equipe."""
    pessoa, pool, chaves = _exigir(acesso), request.app.state.pool, chaves_do_app(request.app)
    equipe = await ler_equipe(pool, chaves, pessoa)
    documentos = await RepositorioPlanos(pool, chaves, pessoa).listar()
    return _json(
        {
            "equipe": equipe and equipe.model_dump(mode="json"),
            "documentos": [{"id": documento["id"], "nome": documento["nome"]} for documento in documentos],
        }
    )


@rotas.post("/api/equipe")
async def criar(request: Request, acesso: AcessoStartup) -> Response:
    pessoa = _exigir(acesso)
    equipe, nova = await criar_equipe(request.app.state.pool, chaves_do_app(request.app), pessoa)
    return _json(equipe.model_dump(mode="json"), 201 if nova else 200)
