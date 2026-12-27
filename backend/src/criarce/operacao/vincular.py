"""Passa um plano sem dono para a conta de uma pessoa."""

import asyncio
from functools import partial
from typing import Literal
from uuid import UUID

from criarce.banco import Conexao, Pool, com_conta, conexao
from criarce.erros import ErroOperacional
from criarce.idempotencia import Efeito, Gravado, Recusa, executar
from criarce.operacao.copiar import (
    Situacao,
    conta_do_sistema,
    copiar,
    descrever,
    na_conta_do_sistema,
    pedido_da_versao,
)
from criarce.planos.repositorio import PlanoLido, gravar_plano, ler_plano
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, ContaMudou, conferir_chave_mestra

_MUDOU = Recusa("origem_mudou", 409)


async def dono_por_email(pool: Pool, email: str) -> UUID | None:
    async with conexao(pool) as con:
        dono: UUID | None = await con.fetchval("select id from users where email = $1", email.strip(ESPACOS_JS).lower())
        return dono


# Falso se o plano mudou depois de lido.
async def _remover(pool: Pool, origem: Conta, chaves: Chaves, lido: PlanoLido) -> bool:
    async def efeito(con: Conexao) -> Efeito | Recusa:
        atual = await ler_plano(con, origem, chaves, lido.plano.id, travar=True)
        if not atual or (atual.entity_id, atual.versao) != (lido.entity_id, lido.versao):
            return _MUDOU
        return await gravar_plano(con, origem, chaves, lido.plano, 200, "vinculado")

    pedido = pedido_da_versao(origem, "remover", "plano.remover", lido.plano, lido.versao)
    r = await executar(pool, origem, pedido, efeito)
    if isinstance(r, Gravado):
        return True
    if isinstance(r, Recusa) and r.motivo == _MUDOU.motivo:
        return False
    raise ErroOperacional("A remoção na conta sem dono foi recusada.")


async def vincular_plano(
    pool: Pool, chaves: Chaves, email: str, plano_id: str
) -> Literal["vinculado", "usuario_inexistente", "plano_inexistente"]:
    await conferir_chave_mestra(pool, chaves)
    dono = await dono_por_email(pool, email)
    if not dono:
        return "usuario_inexistente"
    tentou = copiou = False

    async def levar(lido: PlanoLido, destino: Conta) -> Situacao | None:
        nonlocal tentou
        tentou = True
        try:
            return await copiar(pool, destino, chaves, lido.plano, "vincular", lido.versao)
        except ContaMudou:
            # Nada foi gravado nesta tentativa.
            tentou = copiou
            raise

    try:
        # Um vínculo por vez: dois ao mesmo tempo, para pessoas diferentes, dariam o plano às duas.
        # A trava é da sessão e ocupa uma conexão do pool; ao recebê-la de volta, o asyncpg a solta, também em erro.
        async with conexao(pool) as trava:
            # shortcut: a espera não tem prazo e cinco vínculos no mesmo pool travariam (hoje é um processo por comando), dar prazo se houver chamador concorrente.
            await trava.execute("select pg_advisory_lock(hashtext('criarce.vincular'))")
            origem = await conta_do_sistema(pool, chaves, None, "vinculo")
            # Destino primeiro, origem depois: uma queda no meio deixa o plano nas duas contas, e repetir conclui.
            while True:
                async with com_conta(pool, origem.account_hash) as con:
                    lido = await ler_plano(con, origem, chaves, plano_id)
                if not lido:
                    return "plano_inexistente"
                if not await na_conta_do_sistema(pool, chaves, dono, "vinculo", partial(levar, lido)):
                    raise ErroOperacional("A cópia para a conta da pessoa foi recusada. Nada foi removido.")
                copiou = True
                if await _remover(pool, origem, chaves, lido):
                    return "vinculado"
                # Gravado depois da cópia: a versão nova também precisa chegar ao destino.
    except (Exception, asyncio.CancelledError) as erro:
        # Uma recusa não grava nada; qualquer outra falha na cópia pode ter vindo depois do COMMIT.
        if not tentou or (not copiou and isinstance(erro, ErroOperacional)):
            raise
        raise ErroOperacional(
            "O vínculo parou no meio, e o plano pode estar na conta da pessoa e também na conta sem dono. "
            "Repita o comando com o mesmo e-mail até concluir: com outro, o plano ficaria com as duas pessoas. "
            f"Causa: {descrever(erro)}"
        ) from erro
