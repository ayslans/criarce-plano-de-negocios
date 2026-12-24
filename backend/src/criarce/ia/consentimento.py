"""Autorização de cada pessoa para enviar textos do plano à OpenAI."""

from uuid import UUID

from criarce.banco import Pool, conexao
from criarce.ia.contexto import VERSAO_CONSENTIMENTO


async def consentiu(pool: Pool, usuario_id: UUID) -> bool:
    """Só vale o aceite da versão atual do texto."""
    async with conexao(pool) as con:
        return bool(
            await con.fetchval(
                "select exists (select from consentimentos_ia"
                " where usuario_id = $1 and versao = $2 and revogado_em is null)",
                usuario_id,
                VERSAO_CONSENTIMENTO,
            )
        )


async def registrar_consentimento(pool: Pool, usuario_id: UUID) -> None:
    async with conexao(pool) as con:
        await con.execute(
            "insert into consentimentos_ia (usuario_id, versao) values ($1, $2) on conflict (usuario_id) do update"
            " set versao = excluded.versao, aceito_em = excluded.aceito_em, revogado_em = null",
            usuario_id,
            VERSAO_CONSENTIMENTO,
        )


async def revogar_consentimento(pool: Pool, usuario_id: UUID) -> None:
    async with conexao(pool) as con:
        await con.execute(
            "update consentimentos_ia set revogado_em = now() where usuario_id = $1 and revogado_em is null", usuario_id
        )
