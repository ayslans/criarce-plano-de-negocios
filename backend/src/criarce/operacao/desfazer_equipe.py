"""Desfaz a equipe de uma pessoa, em qualquer situação, e devolve os documentos."""

from criarce.banco import Pool, conexao
from criarce.equipes.repositorio import desfazer_equipe
from criarce.erros import ErroOperacional, IdempotenciaError, ParticipacaoMudou
from criarce.operacao.vincular import dono_por_email
from criarce.seguranca.chaves import Chaves


async def desfazer_equipe_de(pool: Pool, chaves: Chaves, email: str) -> int:
    """Devolve quantos documentos sem dono presente ficaram com a representante."""
    pessoa = await dono_por_email(pool, email)
    if not pessoa:
        raise ErroOperacional("Nenhum usuário com esse e-mail.")
    async with conexao(pool) as con:
        equipe_id = await con.fetchval(
            "select equipe_id from equipe_pessoas where usuario_id = $1 and saida_em is null", pessoa
        )
    if not equipe_id:
        raise ErroOperacional(
            "Essa pessoa não participa de uma equipe agora. Se o comando já foi concluído antes, nada a fazer."
        )
    try:
        return await desfazer_equipe(pool, chaves, equipe_id)
    # A mensagem é para quem usa o app.
    except IdempotenciaError:
        raise ParticipacaoMudou from None
