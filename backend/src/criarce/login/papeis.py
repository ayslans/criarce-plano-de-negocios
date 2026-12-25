"""O que a conta de uma pessoa já guarda, para decidir se o tipo dela pode mudar."""

from uuid import UUID

from criarce.banco import Conexao, assumir_conta, voltar_ao_app
from criarce.seguranca.chaves import Chaves, account_hash


# Na transação de quem chama. Só o registro é consultado: não cria a conta nem abre envelope.
async def tem_documentos(con: Conexao, chaves: Chaves, usuario_id: UUID) -> bool:
    conta = account_hash(chaves, str(usuario_id))
    await assumir_conta(con, "app_agent_rw", conta)
    existe: bool = await con.fetchval(
        "select exists (select from entities.entity_registry"
        " where account_hash = $1 and entity_type = 'plano' and status = 'active')",
        conta,
    )
    await voltar_ao_app(con)
    return existe
