"""Código de entrada por e-mail: um por endereço, de uso único."""

import hmac
import secrets

from criarce.banco import Pool, conexao
from criarce.login.senhas_hash import hash_codigo

VALIDADE_CODIGO_MIN = 10
_MAX_TENTATIVAS = 5
_MAX_ENVIOS_POR_HORA = 5


async def criar_codigo(pool: Pool, email: str, segredo: str) -> str | None:
    """Devolve None quando o e-mail já recebeu um código há menos de um minuto ou atingiu o limite por hora."""
    codigo = f"{secrets.randbelow(1_000_000):06d}"
    async with conexao(pool) as con:
        # E-mail de quem não concluiu a entrada não fica guardado.
        await con.execute("delete from codigos_login where janela_em < now() - interval '1 hour' and expira_em < now()")
        # Uma só instrução: pedidos simultâneos para o mesmo e-mail não passam do limite.
        gravado = await con.fetchval(
            """
            insert into codigos_login as c (email, codigo_hash, expira_em)
            values ($1, $2, now() + make_interval(mins => $3))
            on conflict (email) do update
            set codigo_hash = excluded.codigo_hash, expira_em = excluded.expira_em, tentativas = 0, enviado_em = now(),
              envios = case when c.janela_em < now() - interval '1 hour' then 1 else c.envios + 1 end,
              janela_em = case when c.janela_em < now() - interval '1 hour' then now() else c.janela_em end
            where c.enviado_em < now() - interval '1 minute'
              and (c.janela_em < now() - interval '1 hour' or c.envios < $4)
            returning email
            """,
            email,
            hash_codigo(email, codigo, segredo),
            VALIDADE_CODIGO_MIN,
            _MAX_ENVIOS_POR_HORA,
        )
    return codigo if gravado else None


# Uso único: entre dois pedidos simultâneos com o código certo, só um apaga a linha.
async def _apagar(pool: Pool, email: str, codigo_hash: str) -> bool:
    async with conexao(pool) as con:
        apagado = await con.fetchval(
            "delete from codigos_login where email = $1 and codigo_hash = $2 returning email", email, codigo_hash
        )
    return apagado is not None


# O envio falhou: a pessoa pode pedir outro na hora.
async def descartar_codigo(pool: Pool, email: str, codigo: str, segredo: str) -> None:
    await _apagar(pool, email, hash_codigo(email, codigo, segredo))


async def consumir_codigo(pool: Pool, email: str, codigo: str, segredo: str) -> bool:
    # A tentativa é contada antes da comparação: tentativas em paralelo não passam do limite.
    async with conexao(pool) as con:
        valido: str | None = await con.fetchval(
            """
            update codigos_login set tentativas = tentativas + 1
            where email = $1 and expira_em > now() and tentativas < $2
            returning codigo_hash
            """,
            email,
            _MAX_TENTATIVAS,
        )
    recebido = hash_codigo(email, codigo, segredo)
    return valido is not None and hmac.compare_digest(valido, recebido) and await _apagar(pool, email, recebido)
