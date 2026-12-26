"""Limite de pedidos à IA por pessoa: sugestões de texto e pesquisas de preço."""

from uuid import UUID

from criarce.banco import Pool, conexao
from criarce.erros import Conflito, em_andamento

# O prazo de um pedido, com folga: depois dele, a chave é de um pedido que não terminou.
_ABANDONADO_S = 60


async def reservar_pedido(
    pool: Pool, usuario_id: UUID, bloco: str, maximo: int = 20, chave: str | None = None
) -> int | None:
    """Devolve `None` quando reservou, ou os segundos até liberar. O pedido conta mesmo se a IA falhar.

    Com `chave`, a mesma não reserva duas vezes: lança `IdempotenciaError` enquanto o primeiro pedido pode estar em
    curso e, depois, `Conflito`.
    """
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        # A trava é por pessoa e vale entre as réplicas: sem ela, pedidos simultâneos passariam do limite.
        await con.execute("select pg_advisory_xact_lock(hashtext($1))", f"sugestoes_ia:{usuario_id}")
        # `clock_timestamp`: `now()` é o início da transação, anterior à espera pela trava.
        abandonado: bool | None = await con.fetchval(
            "select criado_em < clock_timestamp() - make_interval(secs => $3) from sugestoes_ia"
            " where usuario_id = $1 and chave = $2",
            usuario_id,
            chave,
            _ABANDONADO_S,
        )
        if abandonado is not None:
            raise (
                Conflito("pesquisa_interrompida", "A pesquisa anterior não terminou. Pesquise de novo.")
                if abandonado
                else em_andamento(5)
            )
        esperar_s: int | None = await con.fetchval(
            "select ceil(extract(epoch from criado_em + interval '1 hour' - clock_timestamp()))::int from sugestoes_ia"
            " where usuario_id = $1 and criado_em > clock_timestamp() - interval '1 hour'"
            " order by criado_em desc offset $2 limit 1",
            usuario_id,
            maximo - 1,
        )
        if esperar_s is not None:
            return max(esperar_s, 1)
        await con.execute(
            "insert into sugestoes_ia (usuario_id, bloco, chave, criado_em) values ($1, $2, $3, clock_timestamp())",
            usuario_id,
            bloco,
            chave,
        )
    return None
