"""Rotas `/api/mentor`: as startups que o mentor acompanha, sem nada do conteúdo dos documentos."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from criarce.banco import Conexao, conexao
from criarce.login.dependencias import AcessoMentor
from criarce.planos.repositorio import tem_plano_ativo
from criarce.planos.rotas import chaves_do_app, resposta_json
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import conferir_chave_mestra, sujeito_da_equipe
from criarce.vinculos import ha_vinculo, ler_nome, listar_acompanhadas

rotas = APIRouter()


class DocumentoDaStartup(BaseModel):
    tipo: Literal["plano"] = "plano"
    situacao: Literal["nao-iniciado", "em-preenchimento"]


class StartupDoMentor(BaseModel):
    id: UUID
    nome: str
    documentos: list[DocumentoDaStartup]


# Lido aqui, e não pelo FastAPI: um id fora do formato vira um que nenhuma equipe tem, e segue o caminho dos demais.
def _id(valor: str) -> UUID:
    try:
        return UUID(valor)
    except ValueError:
        return UUID(int=0)


# A conta da equipe não é aberta: basta o hash dela, e a chave dos documentos fica fora do pedido.
async def _startup(con: Conexao, chaves: Chaves, equipe_id: UUID, nome: str) -> StartupDoMentor:
    iniciado = await tem_plano_ativo(con, account_hash(chaves, sujeito_da_equipe(equipe_id)))
    documento = DocumentoDaStartup(situacao="em-preenchimento" if iniciado else "nao-iniciado")
    return StartupDoMentor(id=equipe_id, nome=nome, documentos=[documento])


@rotas.get("/api/mentor/startups")
async def listar(request: Request, acesso: AcessoMentor) -> Response:
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        acompanhadas = await listar_acompanhadas(con, chaves, acesso.usuario_id)
        startups = [await _startup(con, chaves, equipe_id, nome) for equipe_id, nome in acompanhadas]
    return resposta_json({"startups": [startup.model_dump(mode="json") for startup in startups]})


@rotas.get("/api/mentor/startups/{startup_id}")
async def ler(startup_id: str, request: Request, acesso: AcessoMentor) -> Response:
    pool, chaves, equipe_id = request.app.state.pool, chaves_do_app(request.app), _id(startup_id)
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        # A mesma recusa para startup inexistente, sem vínculo ou com vínculo encerrado: ela não diz qual é o caso.
        if not await ha_vinculo(con, acesso.usuario_id, equipe_id):
            raise HTTPException(403, "Sua conta não tem acesso a esta startup.")
        startup = await _startup(con, chaves, equipe_id, await ler_nome(con, chaves, equipe_id))
    return resposta_json(startup.model_dump(mode="json"))
