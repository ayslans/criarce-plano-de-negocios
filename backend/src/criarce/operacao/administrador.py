"""Define e retira o administrador do CriarCE."""

from datetime import UTC, datetime
from typing import Literal

from criarce.banco import Pool, conexao
from criarce.login.papeis import tem_documentos
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import conferir_chave_mestra, travar_pessoas

type Resultado = Literal["definido", "retirado", "sem_mudanca", "usuario_inexistente", "tem_documentos", "outro_tipo"]


async def definir_administrador(pool: Pool, chaves: Chaves, email: str, *, retirar: bool = False) -> Resultado:
    # Com outra chave, o hash da conta mudaria, e os documentos da pessoa não seriam vistos.
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        usuario_id = await con.fetchval("select id from users where email = $1", email.strip(ESPACOS_JS).lower())
        if not usuario_id:
            return "usuario_inexistente"
        await travar_pessoas(con, [usuario_id])
        usuario = await con.fetchrow("select id, tipo from users where id = $1 for update", usuario_id)
        assert usuario
        if usuario["tipo"] == "mentor":
            return "outro_tipo"
        novo = "startup" if retirar else "criarce"
        if usuario["tipo"] == novo:
            return "sem_mudanca"
        if not retirar and await tem_documentos(con, chaves, usuario["id"]):
            return "tem_documentos"
        agora = datetime.now(UTC)
        await con.execute("update users set tipo = $2, updated_at = $3 where id = $1", usuario["id"], novo, agora)
        if retirar:
            await con.execute(
                "update sessoes set encerrada_em = $2 where user_id = $1 and encerrada_em is null", usuario["id"], agora
            )
    return "retirado" if retirar else "definido"
