"""Aplica `backend/migracoes`, com o mesmo registro do Drizzle, e prepara as chaves."""

import hashlib
import json
from pathlib import Path

import asyncpg

from criarce.banco import destino
from criarce.operacao.preparar import preparar_chaves, preparar_login_do_app
from criarce.seguranca.chaves import dir_chaves

MIGRACOES = Path(__file__).parents[3] / "migracoes"

# Como o migrador do Drizzle: vale a data do último registro, e tudo entra em uma única transação.
_REGISTRO = """
create schema if not exists drizzle;
create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint);
"""


async def _aplicar(con: "asyncpg.Connection[asyncpg.Record]") -> int:
    entradas = json.loads((MIGRACOES / "meta" / "_journal.json").read_text(encoding="utf-8"))["entries"]
    async with con.transaction():
        await con.execute(_REGISTRO)
        ultima: int | None = await con.fetchval("select max(created_at) from drizzle.__drizzle_migrations")
        novas = [e for e in entradas if ultima is None or ultima < e["when"]]
        for entrada in novas:
            conteudo = (MIGRACOES / f"{entrada['tag']}.sql").read_bytes()
            for comando in conteudo.decode().split("--> statement-breakpoint"):
                await con.execute(comando)
            await con.execute(
                "insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)",
                hashlib.sha256(conteudo).hexdigest(),
                entrada["when"],
            )
    return len(novas)


# Devolve quantas migrações aplicou.
async def migrar(url: str, diretorio: str | Path | None = None) -> int:
    diretorio = diretorio or dir_chaves()
    dsn, segundos = destino(url)
    con = await asyncpg.connect(dsn, timeout=segundos)  # type: ignore[arg-type]  # `None` é sem limite
    try:
        # Trava da sessão, solta ao fechar: execuções simultâneas esperam a sua vez.
        await con.execute("select pg_advisory_lock(hashtext('criarce.migrar'))")
        aplicadas = await _aplicar(con)
        await preparar_chaves(con, diretorio)
        await preparar_login_do_app(con, diretorio)
        return aplicadas
    finally:
        await con.close()
