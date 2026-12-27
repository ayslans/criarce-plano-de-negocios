"""Entrada por senha. O scrypt roda sempre sem conexão emprestada, para não esvaziar o pool."""

from datetime import UTC, datetime
from uuid import UUID

from criarce.banco import Pool, conexao
from criarce.login.senhas_hash import hash_senha, senha_confere

_MAX_TENTATIVAS = 10


# Quem chama já conferiu o código enviado ao e-mail. Sessões abertas caem: quem entrou com a senha antiga sai.
async def gravar_senha(pool: Pool, usuario_id: UUID, senha: str) -> None:
    senha_hash = await hash_senha(senha)
    agora = datetime.now(UTC)
    async with conexao(pool) as con, con.transaction():
        await con.execute(
            """
            insert into senhas_login (user_id, senha_hash, tentativas, atualizado_em) values ($1, $2, 0, $3)
            on conflict (user_id) do update
            set senha_hash = excluded.senha_hash, tentativas = 0, atualizado_em = excluded.atualizado_em
            """,
            usuario_id,
            senha_hash,
            agora,
        )
        await con.execute(
            "update sessoes set encerrada_em = $1 where user_id = $2 and encerrada_em is null", agora, usuario_id
        )


# Devolve o id do usuário, ou None sem dizer o motivo.
async def conferir_senha(pool: Pool, email: str, senha: str) -> UUID | None:
    # A tentativa é contada antes da comparação: tentativas em paralelo não passam do limite.
    async with conexao(pool) as con:
        conta = await con.fetchrow(
            """
            update senhas_login
            set tentativas = case when janela_em < now() - interval '15 minutes' then 1 else tentativas + 1 end,
              janela_em = case when janela_em < now() - interval '15 minutes' then now() else janela_em end
            where user_id in (select id from users where email = $1)
              and (janela_em < now() - interval '15 minutes' or tentativas < $2)
            returning user_id, senha_hash
            """,
            email,
            _MAX_TENTATIVAS,
        )
    confere = await senha_confere(senha, conta["senha_hash"] if conta else None)
    if not conta or not confere:
        return None

    usuario_id: UUID = conta["user_id"]
    async with conexao(pool) as con:
        await con.execute("update senhas_login set tentativas = 0 where user_id = $1", usuario_id)
    return usuario_id
