"""Registro de um ato na auditoria da conta de quem o fez."""

import json
import uuid

from criarce.banco import Conexao, assumir_conta, voltar_ao_app


# Na transação do ato. A conta já precisa existir: abra-a antes, com `abrir_conta_pessoal`.
# `ids` leva só identificadores.
async def registrar_ato(con: Conexao, account_hash: str, acao: str, **ids: str) -> None:
    await assumir_conta(con, "app_agent_rw", account_hash)
    await con.execute(
        "insert into audit.agent_action_log (account_hash, correlation_id, action_name, outcome, metadata)"
        " values ($1, $2, $3, 'executed', $4)",
        account_hash,
        uuid.uuid4(),
        acao,
        json.dumps(ids),
    )
    await voltar_ao_app(con)
