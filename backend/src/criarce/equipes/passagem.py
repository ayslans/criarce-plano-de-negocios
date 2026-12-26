"""Documentos entre a conta de uma pessoa e a da equipe.

Tudo aqui roda na transação e com as travas de quem chama (equipe, convites, pessoas), com o papel do app. As contas
já vêm abertas, e uma só conexão alterna entre elas. Qualquer erro precisa desfazer a transação inteira.
"""

from collections.abc import Mapping
from uuid import UUID

from criarce.banco import Conexao, assumir_conta, voltar_ao_app
from criarce.documentos import DA_STARTUP
from criarce.documentos.guarda import arquivar, ler_ativos
from criarce.documentos.textos import copiar_para, passar_para
from criarce.planos.repositorio import atualizar_original, receber_copia
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta


async def levar_documentos(con: Conexao, chaves: Chaves, pessoal: Conta, equipe: Conta, participacao_id: UUID) -> int:
    """Arquiva cada documento ativo da pessoa e o copia para a equipe. Devolve quantos foram copiados.

    Do que só pode haver um por conta, vale o da equipe: o da pessoa fica guardado na conta dela.
    """
    await assumir_conta(con, "app_agent_rw", pessoal.account_hash)
    originais = [documento for tipo in DA_STARTUP for documento in await ler_ativos(con, pessoal, tipo)]
    await arquivar(con, pessoal, originais)

    await assumir_conta(con, "app_agent_rw", equipe.account_hash)
    passagens, guardados = [], []
    for original in originais:
        copiar = receber_copia if original.tipo == "plano" else copiar_para
        if copia := await copiar(con, equipe, chaves, original):
            passagens.append((participacao_id, original.entity_id, copia))
        else:
            guardados.append((participacao_id, original.entity_id))

    await voltar_ao_app(con)
    await con.executemany(
        "insert into equipe_passagens (participacao_id, origem_entity_id, destino_entity_id) values ($1, $2, $3)",
        passagens,
    )
    await con.executemany("insert into equipe_guardados (participacao_id, entity_id) values ($1, $2)", guardados)
    return len(passagens)


async def devolver_originais(con: Conexao, pessoal: Conta, participacao_id: UUID) -> int:
    """Reativa os documentos que esta participação arquivou, como estavam na entrada, e devolve quantos foram.

    Só vale ao encerrar a participação: antes disso, a pessoa ficaria com o documento em duas contas.
    """
    await assumir_conta(con, "app_agent_rw", pessoal.account_hash)
    reativados = await con.fetch(
        "update entities.entity_registry set status = 'active' where account_hash = $1 and status = 'archived'"
        " and entity_id in (select origem_entity_id from equipe_passagens where participacao_id = $2"
        " union all select entity_id from equipe_guardados where participacao_id = $2)"
        " returning entity_id",
        pessoal.account_hash,
        participacao_id,
    )
    await voltar_ao_app(con)
    return len(reativados)


async def repartir_documentos(
    con: Conexao, chaves: Chaves, equipe: Conta, pessoais: Mapping[UUID, Conta], representante: Conta
) -> int:
    """Desfaz a passagem com o conteúdo atual. `pessoais` traz a conta de cada participação ativa.

    O que uma pessoa presente trouxe volta a ela. O resto fica com a representante, e a contagem dele é a resposta.
    Os documentos da equipe terminam arquivados.
    """
    passagens = await con.fetch(
        "select p.destino_entity_id, p.origem_entity_id, p.participacao_id, e.usuario_id"
        " from equipe_passagens p join equipe_pessoas e on e.id = p.participacao_id where e.equipe_id = $1",
        equipe.equipe_id,
    )
    passagem_de = {passagem["destino_entity_id"]: passagem for passagem in passagens}
    presentes = {conta.usuario_id: conta for conta in pessoais.values()}

    # Todos os originais antes de qualquer cópia: um id só está livre se nenhum deles o usa.
    for participacao_id, pessoal in pessoais.items():
        await devolver_originais(con, pessoal, participacao_id)
    await assumir_conta(con, "app_agent_rw", equipe.account_hash)
    documentos = [documento for tipo in DA_STARTUP for documento in await ler_ativos(con, equipe, tipo)]
    await arquivar(con, equipe, documentos)
    # O que os comandos de operação gravaram na equipe a partir da origem de outra pessoa.
    convertidos = await con.fetch(
        "select entity_id from ledger.transactions where account_hash = $1 and status = 'committed'"
        " and payload_delta->>'dono' <> $2",
        equipe.account_hash,
        str(representante.usuario_id),
    )
    de_colegas = {linha["entity_id"] for linha in convertidos} | {
        passagem["destino_entity_id"] for passagem in passagens if passagem["usuario_id"] != representante.usuario_id
    }

    sem_dono = 0
    for documento in documentos:
        passagem = passagem_de.get(documento.entity_id)
        dono = presentes.get(passagem["usuario_id"]) if passagem else None
        destino = dono or representante
        await assumir_conta(con, "app_agent_rw", destino.account_hash)
        if documento.tipo != "plano":
            await passar_para(con, destino, chaves, documento)
        elif passagem and passagem["participacao_id"] in pessoais:
            await atualizar_original(con, destino, chaves, passagem["origem_entity_id"], documento)
        else:
            # Também o que a pessoa trouxe em uma participação anterior: o original já recebe a cópia da atual.
            # Com o id de um colega, o documento seria tomado por um plano antigo da representante.
            de_colega = dono is None and documento.entity_id in de_colegas
            await receber_copia(con, destino, chaves, documento, id_novo=de_colega)
        sem_dono += dono is None
    await voltar_ao_app(con)
    return sem_dono
