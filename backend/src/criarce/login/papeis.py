"""O que a conta de uma pessoa já guarda, para decidir se o tipo dela pode mudar."""

from uuid import UUID

from criarce.banco import Conexao, assumir_conta, voltar_ao_app
from criarce.documentos import DA_STARTUP
from criarce.erros import ContaDeOutroTipo
from criarce.seguranca.chaves import Chaves, account_hash


# Só contas de startup têm documentos ou equipe. Com a pessoa travada, o tipo não muda até o fim da transação.
async def exigir_startup(con: Conexao, usuario_id: UUID) -> None:
    if await con.fetchval("select tipo from users where id = $1", usuario_id) != "startup":
        raise ContaDeOutroTipo


# Na transação de quem chama. Só o registro é consultado: não cria a conta nem abre envelope.
# Para mudar o tipo com a resposta, chame antes `travar_pessoas`: sem ela, uma gravação em curso não aparece.
async def tem_documentos(con: Conexao, chaves: Chaves, usuario_id: UUID) -> bool:
    # Quem participa de uma equipe tem os documentos dela.
    if await con.fetchval(
        "select exists (select from equipe_pessoas where usuario_id = $1 and saida_em is null)", usuario_id
    ):
        return True
    conta = account_hash(chaves, str(usuario_id))
    await assumir_conta(con, "app_agent_rw", conta)
    existe: bool = await con.fetchval(
        "select exists (select from entities.entity_registry"
        " where account_hash = $1 and entity_type = any($2) and status = 'active')",
        conta,
        DA_STARTUP,
    )
    await voltar_ao_app(con)
    return existe
