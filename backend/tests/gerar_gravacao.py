"""Grava `vetores/gravacao-python.json`: o que o repositório em Python grava, para o TypeScript abrir e reconhecer.

Os pedidos são os de `gravacao.json`. Ids, datas e cifra são aleatórios: rode uma vez e versione.
Uso, em `backend`, com o banco de teste no ar: `uv run python tests/gerar_gravacao.py`.
"""

import asyncio
import json
import os
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg
from conftest import PADRAO, banco_novo, validar_url_teste

from criarce.login.sessoes import Acesso
from criarce.operacao.migrar import MIGRACOES
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.schema import serializar
from criarce.seguranca.chaves import derivar_chaves, impressao_da_chave

VETORES = Path(__file__).parent / "vetores"


async def gerar(servidor: str) -> dict[str, Any]:
    pedidos = json.loads((VETORES / "gravacao.json").read_text(encoding="utf-8"))
    chaves = derivar_chaves(bytes.fromhex(pedidos["mestra"]))
    acesso = Acesso(UUID(pedidos["acesso"]["usuarioId"]), pedidos["acesso"]["sessaoHash"])
    async with banco_novo(servidor) as url, asyncpg.create_pool(url) as pool:
        for sql in sorted(MIGRACOES.glob("*.sql")):
            await pool.execute(sql.read_text(encoding="utf-8"))
        await pool.execute("insert into security.chave_mestra (impressao) values ($1)", impressao_da_chave(chaves))
        repo = RepositorioPlanos(pool, chaves, acesso)

        nome, chave = pedidos["criado"]["nome"], "gravacao-python-0"
        criado = {"nome": nome, "chave": chave, "resposta": serializar(await repo.criar(nome, chave))}
        secoes = []
        for i, s in enumerate(pedidos["secoes"], 1):
            pedido = {"secao": s["secao"], "dados": s["dados"], "chave": f"gravacao-python-{i}"}
            salvo = await repo.salvar_secao(criado["resposta"]["id"], **pedido)
            secoes.append({**pedido, "resposta": serializar(salvo)})
        tabelas = {
            nome: [json.loads(linha[0]) for linha in await pool.fetch(f"select to_jsonb(t) from {nome} t")]
            for nome in pedidos["tabelas"]
        }
    return {
        "mestra": pedidos["mestra"],
        "acesso": pedidos["acesso"],
        "criado": criado,
        "secoes": secoes,
        "tabelas": tabelas,
    }


if __name__ == "__main__":
    servidor = os.environ.get("TEST_DATABASE_URL", PADRAO)
    validar_url_teste(servidor, os.environ.get("DATABASE_URL"))
    # Escapado: o plano tem um surrogate solto, que não existe em UTF-8.
    saida = json.dumps(asyncio.run(gerar(servidor)), indent=2) + "\n"
    (VETORES / "gravacao-python.json").write_text(saida, encoding="utf-8", newline="\n")
