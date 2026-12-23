"""Passa um plano sem dono para a conta de uma pessoa."""

from typing import Literal
from uuid import UUID

from criarce.banco import Conexao, Pool, com_conta, conexao
from criarce.erros import ErroOperacional
from criarce.idempotencia import Efeito, Gravado, Recusa, executar
from criarce.operacao.copiar import conta_do_sistema, copiar, pedido_da_versao
from criarce.planos.repositorio import gravar_plano, ler_plano
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import conferir_chave_mestra

_MUDOU = Recusa("origem_mudou", 409)


async def dono_por_email(pool: Pool, email: str) -> UUID | None:
    async with conexao(pool) as con:
        dono: UUID | None = await con.fetchval("select id from users where email = $1", email.strip(ESPACOS_JS).lower())
        return dono


# Destino primeiro, origem depois: uma queda no meio deixa o plano nas duas contas, e repetir conclui.
async def vincular_plano(
    pool: Pool, chaves: Chaves, email: str, plano_id: str
) -> Literal["vinculado", "usuario_inexistente", "plano_inexistente"]:
    await conferir_chave_mestra(pool, chaves)
    dono = await dono_por_email(pool, email)
    if not dono:
        return "usuario_inexistente"
    origem = await conta_do_sistema(pool, chaves, None, "vinculo")
    async with com_conta(pool, origem.account_hash) as con:
        lido = await ler_plano(con, origem, chaves, plano_id)
    if not lido:
        return "plano_inexistente"

    plano, versao, entity_id = lido.plano, lido.versao, lido.entity_id
    destino = await conta_do_sistema(pool, chaves, dono, "vinculo")
    if not await copiar(pool, destino, chaves, plano, "vincular", versao):
        raise ErroOperacional("A cópia para a conta da pessoa foi recusada. Nada foi removido.")

    async def remover(con: Conexao) -> Efeito | Recusa:
        atual = await ler_plano(con, origem, chaves, plano.id, travar=True)
        if not atual or (atual.entity_id, atual.versao) != (entity_id, versao):
            return _MUDOU
        return await gravar_plano(con, origem, chaves, plano, 200, "vinculado")

    pedido = pedido_da_versao(origem, "remover", "plano.remover", plano, versao)
    r = await executar(pool, origem, pedido, remover)
    if isinstance(r, Gravado):
        return "vinculado"
    # Gravado depois da cópia: a versão nova também precisa chegar ao destino.
    if isinstance(r, Recusa) and r.motivo == _MUDOU.motivo:
        return await vincular_plano(pool, chaves, email, plano_id)
    raise ErroOperacional(
        "O plano foi copiado para a pessoa, mas a remoção na conta sem dono foi recusada. Rode o comando de novo."
    )
