"""Limite de pedidos de sugestão por pessoa."""

from uuid import UUID

from criarce.banco import Pool, conexao

_MAX_POR_HORA = 20


async def reservar_pedido(pool: Pool, usuario_id: UUID, bloco: str) -> int | None:
    """Devolve `None` quando reservou, ou os segundos até liberar. O pedido conta mesmo se a IA falhar."""
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        # A trava é por pessoa e vale entre as réplicas: sem ela, pedidos simultâneos passariam do limite.
        await con.execute("select pg_advisory_xact_lock(hashtext($1))", f"sugestoes_ia:{usuario_id}")
        # `clock_timestamp`: `now()` é o início da transação, anterior à espera pela trava.
        esperar_s: int | None = await con.fetchval(
            "select ceil(extract(epoch from criado_em + interval '1 hour' - clock_timestamp()))::int from sugestoes_ia"
            " where usuario_id = $1 and criado_em > clock_timestamp() - interval '1 hour'"
            " order by criado_em desc offset $2 limit 1",
            usuario_id,
            _MAX_POR_HORA - 1,
        )
        if esperar_s is not None:
            return max(esperar_s, 1)
        await con.execute(
            "insert into sugestoes_ia (usuario_id, bloco, criado_em) values ($1, $2, clock_timestamp())",
            usuario_id,
            bloco,
        )
    return None
