"""Rota `/api/conta`: o que a interface precisa saber da pessoa da sessão."""

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from criarce.banco import conexao
from criarce.login.dependencias import AcessoAtual
from criarce.login.sessoes import Tipo

rotas = APIRouter()


class Conta(BaseModel):
    tipo: Tipo
    nome: str | None
    ativo: bool


@rotas.get("/api/conta")
async def ler(request: Request, acesso: AcessoAtual) -> Conta:
    if not acesso:
        raise HTTPException(404)
    async with conexao(request.app.state.pool) as con:
        nome = await con.fetchval("select name from users where id = $1", acesso.usuario_id)
    return Conta(tipo=acesso.tipo, nome=nome, ativo=not acesso.encerrado)
