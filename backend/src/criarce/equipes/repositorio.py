"""A equipe de uma startup: leitura, criação, entrada e saída de pessoas, representação e encerramento.

Toda conta é aberta antes da transação, que usa uma só conexão. Com as travas, o que foi lido antes é conferido de novo,
e a operação recomeça se mudou.
"""

from typing import Literal
from uuid import UUID, uuid4

import asyncpg
from pydantic import BaseModel

from criarce.auditoria import registrar_ato
from criarce.banco import Conexao, Pool, assumir_conta, conexao, voltar_ao_app
from criarce.convites.repositorio import Convite, listar
from criarce.equipes.nome import abrir_nome, abrir_perfil, selar_nome, selar_perfil
from criarce.equipes.passagem import devolver_originais, levar_documentos, repartir_documentos
from criarce.erros import Conflito, SoRepresentante, em_andamento
from criarce.jornada.repositorio import (
    com_dados,
    dados_da_equipe,
    gravar_da_equipe,
    gravar_linha,
    ler_da_equipe,
    ler_linha,
)
from criarce.jornada.schema import Jornada
from criarce.login.papeis import exigir_startup
from criarce.login.sessoes import Acesso
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import (
    Conta,
    abrir_conta,
    abrir_conta_da_equipe,
    abrir_conta_pessoal,
    conferir_chave_mestra,
    travar_pessoas,
)

_TENTATIVAS = 3


class Pessoa(BaseModel):
    # Da participação, e não da conta: quem sai e volta recebe outro.
    id: UUID
    nome: str | None
    # Só de quem ainda não tem nome gravado.
    email: str | None
    funcao: str | None
    papel: Literal["representante", "integrante"]
    voce: bool


class Equipe(BaseModel):
    id: UUID
    startup: str
    situacao: Literal["em-formacao", "formada"]
    representante: bool
    pessoas: list[Pessoa]
    # Nulo para integrante.
    convites: list[Convite] | None


def _pessoa(equipe: Conta, linha: asyncpg.Record) -> Pessoa:
    envelope = linha["perfil_envelope"]
    perfil = abrir_perfil(equipe, linha["usuario_id"], envelope) if envelope else None
    return Pessoa(
        id=linha["id"],
        nome=perfil["nome"] if perfil else None,
        email=None if perfil else linha["email"],
        funcao=perfil["papel"] if perfil else None,
        papel=linha["papel"],
        voce=linha["usuario_id"] == equipe.usuario_id,
    )


# Com o papel do app. `None` se a pessoa que abriu a conta não participa mais.
async def _ler(con: Conexao, chaves: Chaves, equipe: Conta) -> Equipe | None:
    linhas = await con.fetch(
        "select p.id, p.usuario_id, p.papel, p.perfil_envelope, u.email, e.id as equipe_id, e.nome_envelope"
        " from equipe_pessoas p join equipes e on e.id = p.equipe_id join users u on u.id = p.usuario_id"
        " where p.equipe_id = $1 and p.saida_em is null order by p.entrada_em, p.id",
        equipe.equipe_id,
    )
    pessoas = [_pessoa(equipe, linha) for linha in linhas]
    voce = next((pessoa for pessoa in pessoas if pessoa.voce), None)
    if not voce:
        return None
    representante = voce.papel == "representante"
    return Equipe(
        id=linhas[0]["equipe_id"],
        startup=abrir_nome(chaves, linhas[0]["equipe_id"], linhas[0]["nome_envelope"]),
        situacao="formada" if len(pessoas) > 1 else "em-formacao",
        representante=representante,
        pessoas=pessoas,
        convites=await listar(con, linhas[0]["equipe_id"]) if representante else None,
    )


async def ler_equipe(pool: Pool, chaves: Chaves, acesso: Acesso) -> Equipe | None:
    await conferir_chave_mestra(pool, chaves)
    conta = await abrir_conta(pool, chaves, acesso)
    if not conta.equipe_id:
        return None
    async with conexao(pool) as con:
        return await _ler(con, chaves, conta)


async def _ler_jornada(con: Conexao, pessoal: Conta) -> Jornada | None:
    await assumir_conta(con, "app_agent_rw", pessoal.account_hash)
    linha = await ler_linha(con, pessoal)
    await voltar_ao_app(con)
    return None if linha is None else Jornada.model_validate(linha)


# Na transação. `None` se a pessoa já participa de uma equipe. A linha da equipe é nova, e ninguém mais pode esperar
# por ela: aqui, a trava da pessoa é a primeira.
async def _criar(con: Conexao, chaves: Chaves, pessoal: Conta, equipe: Conta) -> Equipe | None:
    assert pessoal.usuario_id and equipe.equipe_id
    await travar_pessoas(con, [pessoal.usuario_id])
    if await con.fetchval(
        "select true from equipe_pessoas where usuario_id = $1 and saida_em is null", pessoal.usuario_id
    ):
        return None
    await exigir_startup(con, pessoal.usuario_id)
    jornada = await _ler_jornada(con, pessoal)
    if not jornada:
        raise Conflito("sem_perfil", "Preencha as boas-vindas antes de criar a equipe: ela usa o nome da startup.")

    await con.execute(
        "insert into equipes (id, nome_envelope) values ($1, $2)",
        equipe.equipe_id,
        selar_nome(chaves, equipe.equipe_id, jornada.perfil.startup),
    )
    participacao_id: UUID = await con.fetchval(
        "insert into equipe_pessoas (equipe_id, usuario_id, papel, perfil_envelope)"
        " values ($1, $2, 'representante', $3) returning id",
        equipe.equipe_id,
        pessoal.usuario_id,
        selar_perfil(equipe, jornada.perfil),
    )
    await assumir_conta(con, "app_agent_rw", equipe.account_hash)
    await gravar_da_equipe(con, equipe, dados_da_equipe(jornada))
    await levar_documentos(con, chaves, pessoal, equipe, participacao_id)
    await _auditar(con, equipe, "equipe.criar", participacao=str(participacao_id))
    return await _ler(con, chaves, equipe)


async def criar_equipe(pool: Pool, chaves: Chaves, acesso: Acesso) -> tuple[Equipe, bool]:
    """A equipe da pessoa, e se ela nasceu agora. Quem já participa de uma recebe essa mesma."""
    # O mesmo em toda tentativa: uma falha deixa no máximo uma conta de equipe sem uso.
    equipe_id = uuid4()
    for _ in range(_TENTATIVAS):
        if existente := await ler_equipe(pool, chaves, acesso):
            return existente, False
        pessoal = await abrir_conta_pessoal(pool, chaves, acesso)
        equipe = await abrir_conta_da_equipe(pool, chaves, equipe_id, acesso)
        try:
            async with conexao(pool) as con, con.transaction(isolation="read_committed"):
                if nova := await _criar(con, chaves, pessoal, equipe):
                    return nova, True
        except asyncpg.UniqueViolationError as erro:
            # Uma participação ativa por pessoa: outra transação chegou antes. Outro índice seria um defeito.
            if erro.constraint_name != "equipe_pessoas_ativa_idx":
                raise
    raise em_andamento(1)


async def _participacoes(con: Conexao, equipe_id: UUID) -> dict[UUID, asyncpg.Record]:
    linhas = await con.fetch(
        "select id, usuario_id, papel from equipe_pessoas where equipe_id = $1 and saida_em is null", equipe_id
    )
    return {linha["usuario_id"]: linha for linha in linhas}


# Quem muda a participação ou a função de alguém trava antes a linha da equipe: com ela, os papéis não mudam.
async def _travar_equipe(con: Conexao, equipe_id: UUID) -> None:
    await con.execute("select from equipes where id = $1 for update", equipe_id)


async def travar_como_representante(con: Conexao, usuario_id: UUID) -> UUID:
    """Na transação, a primeira trava: a equipe em que esta pessoa é a representante."""
    ativa = "select equipe_id from equipe_pessoas where usuario_id = $1 and saida_em is null"
    equipe_id: UUID | None = await con.fetchval(ativa, usuario_id)
    if not equipe_id:
        raise SoRepresentante
    await _travar_equipe(con, equipe_id)
    if await con.fetchval(f"{ativa} and papel = 'representante'", usuario_id) != equipe_id:
        raise SoRepresentante
    return equipe_id


async def conferir_convidado(con: Conexao, equipe_id: UUID, email: str) -> None:
    """Recusa só quem está nesta equipe. De outra conta ou equipe, nada é dito a quem convida."""
    pessoas = await con.fetch(
        "select u.email from equipe_pessoas p join users u on u.id = p.usuario_id"
        " where p.equipe_id = $1 and p.saida_em is null",
        equipe_id,
    )
    if email in [pessoa["email"].strip(ESPACOS_JS).lower() for pessoa in pessoas]:
        raise Conflito("ja_participa", "Esta pessoa já participa da equipe.")


async def entrar(con: Conexao, chaves: Chaves, pessoal: Conta, equipe: Conta, convite_id: UUID) -> None:
    """Na transação do aceite, que já travou e conferiu a equipe, o convite e a pessoa."""
    jornada = await _ler_jornada(con, pessoal)
    participacao_id: UUID = await con.fetchval(
        "insert into equipe_pessoas (equipe_id, usuario_id, papel, perfil_envelope)"
        " values ($1, $2, 'integrante', $3) returning id",
        equipe.equipe_id,
        pessoal.usuario_id,
        selar_perfil(equipe, jornada.perfil) if jornada else None,
    )
    await levar_documentos(con, chaves, pessoal, equipe, participacao_id)
    await _auditar(con, equipe, "equipe.entrar", participacao=str(participacao_id), convite=str(convite_id))


async def _auditar(con: Conexao, equipe: Conta, acao: str, **ids: str) -> None:
    await registrar_ato(con, equipe.account_hash, acao, equipe=str(equipe.equipe_id), **ids)


# Com a equipe e a pessoa travadas. `pessoal` é a conta de quem sai.
async def _encerrar(con: Conexao, equipe: Conta, pessoal: Conta, participacao_id: UUID, acao: str) -> None:
    await con.execute("update equipe_pessoas set saida_em = clock_timestamp() where id = $1", participacao_id)
    await devolver_originais(con, pessoal, participacao_id)
    await _auditar(con, equipe, acao, participacao=str(participacao_id))


# A equipe nunca fica sem representante.
def _nao_pode_sair(participacoes: dict[UUID, asyncpg.Record]) -> Conflito:
    if len(participacoes) > 1:
        return Conflito("passe_a_representacao", "Para sair, passe antes a representação a um colega.")
    return Conflito("desfaca_a_equipe", 'Você é a única pessoa da equipe. Para encerrá-la, use "Desfazer equipe".')


async def sair(pool: Pool, chaves: Chaves, acesso: Acesso, equipe_id: UUID) -> None:
    """Devolve à pessoa o que ela trouxe. Se `equipe_id` não é a equipe atual dela, nada muda."""
    await conferir_chave_mestra(pool, chaves)
    equipe = await abrir_conta(pool, chaves, acesso)
    if equipe.equipe_id != equipe_id:
        return
    pessoal = await abrir_conta_pessoal(pool, chaves, acesso)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        await _travar_equipe(con, equipe_id)
        await travar_pessoas(con, [acesso.usuario_id])
        participacoes = await _participacoes(con, equipe_id)
        propria = participacoes.get(acesso.usuario_id)
        if not propria:
            return
        if propria["papel"] == "representante":
            raise _nao_pode_sair(participacoes)
        await _encerrar(con, equipe, pessoal, propria["id"], "equipe.sair")


# A conta da equipe de quem pede e a pessoa daquela participação, que não mudam.
async def _abrir_alvo(pool: Pool, chaves: Chaves, acesso: Acesso, participacao_id: UUID) -> tuple[Conta, UUID]:
    await conferir_chave_mestra(pool, chaves)
    equipe = await abrir_conta(pool, chaves, acesso)
    async with conexao(pool) as con:
        alvo: UUID | None = await con.fetchval(
            "select usuario_id from equipe_pessoas where id = $1 and equipe_id = $2", participacao_id, equipe.equipe_id
        )
    if not alvo:
        raise SoRepresentante
    return equipe, alvo


async def encerrar_participacao(pool: Pool, chaves: Chaves, acesso: Acesso, participacao_id: UUID) -> Equipe:
    equipe, alvo = await _abrir_alvo(pool, chaves, acesso, participacao_id)
    assert equipe.equipe_id
    pessoal = await abrir_conta_pessoal(pool, chaves, Acesso(alvo, acesso.sessao_hash))
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        await _travar_equipe(con, equipe.equipe_id)
        await travar_pessoas(con, [alvo])
        participacoes = await _participacoes(con, equipe.equipe_id)
        propria = participacoes.get(acesso.usuario_id)
        if not propria or propria["papel"] != "representante":
            raise SoRepresentante
        if alvo == acesso.usuario_id:
            raise _nao_pode_sair(participacoes)
        # Por participação, e não por pessoa: quem saiu pode ter voltado, com outra.
        if participacao_id in [p["id"] for p in participacoes.values()]:
            await _encerrar(con, equipe, pessoal, participacao_id, "equipe.encerrar")
        lida = await _ler(con, chaves, equipe)
    assert lida
    return lida


async def passar_representacao(pool: Pool, chaves: Chaves, acesso: Acesso, participacao_id: UUID) -> Equipe:
    equipe, alvo = await _abrir_alvo(pool, chaves, acesso, participacao_id)
    assert equipe.equipe_id
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        await _travar_equipe(con, equipe.equipe_id)
        await travar_pessoas(con, [acesso.usuario_id, alvo])
        ativas = {p["id"]: p for p in (await _participacoes(con, equipe.equipe_id)).values()}
        propria = next((p for p in ativas.values() if p["usuario_id"] == acesso.usuario_id), None)
        nova = ativas.get(participacao_id)
        # A repetição chega de quem já não representa. Para qualquer colega, nada muda nem é revelado.
        repetida = nova is not None and nova["papel"] == "representante"
        if not propria or (propria["papel"] != "representante" and not repetida):
            raise SoRepresentante
        if not nova:
            raise Conflito("pessoa_saiu", "Esta pessoa não participa mais da equipe.")
        if not repetida:
            # Nesta ordem: o índice aceita uma representante por vez.
            for id_, papel in ((propria["id"], "integrante"), (nova["id"], "representante")):
                await con.execute("update equipe_pessoas set papel = $2 where id = $1", id_, papel)
            await _auditar(con, equipe, "equipe.representar", participacao=str(participacao_id))
        lida = await _ler(con, chaves, equipe)
    assert lida
    return lida


# Startup, cidade e trilha atuais, na jornada da representante. Sem perfil próprio, não há jornada para recebê-las, e
# elas continuam na conta da equipe.
async def _devolver_jornada(con: Conexao, chaves: Chaves, equipe: Conta, representante: Conta, nome: bytes) -> None:
    assert equipe.equipe_id
    jornada = await _ler_jornada(con, representante)
    if not jornada:
        return
    await assumir_conta(con, "app_agent_rw", equipe.account_hash)
    dados = await ler_da_equipe(con, equipe, abrir_nome(chaves, equipe.equipe_id, nome))
    await assumir_conta(con, "app_agent_rw", representante.account_hash)
    await gravar_linha(con, representante, com_dados(jornada, dados).model_dump())
    await voltar_ao_app(con)


# Na transação. `None` se os participantes não são mais os das contas abertas; até aí, nada foi gravado.
async def _desfazer(
    con: Conexao, chaves: Chaves, equipe: Conta, contas: dict[UUID, Conta], quem: Acesso | None
) -> int | None:
    assert equipe.equipe_id
    nome: bytes = await con.fetchval("select nome_envelope from equipes where id = $1 for update", equipe.equipe_id)
    pendentes = await con.fetch(
        "select id from convites where equipe_id = $1 and aceito_em is null and cancelado_em is null"
        " order by id for update",
        equipe.equipe_id,
    )
    await travar_pessoas(con, contas)
    participacoes = await _participacoes(con, equipe.equipe_id)
    if quem and (propria := participacoes.get(quem.usuario_id)):
        if propria["papel"] != "representante":
            raise SoRepresentante
        if len(participacoes) > 1:
            raise Conflito("equipe_com_colegas", "Para desfazer a equipe, encerre antes a participação dos colegas.")
    if participacoes.keys() != contas.keys():
        return None

    representante = next(contas[id_] for id_, p in participacoes.items() if p["papel"] == "representante")
    pessoais = {p["id"]: contas[id_] for id_, p in participacoes.items()}
    sem_dono = await repartir_documentos(con, chaves, equipe, pessoais, representante)
    await _devolver_jornada(con, chaves, equipe, representante, nome)

    await con.execute(
        "update equipe_pessoas set saida_em = clock_timestamp() where equipe_id = $1 and saida_em is null",
        equipe.equipe_id,
    )
    await con.execute(
        "update convites set cancelado_em = clock_timestamp() where id = any($1)", [c["id"] for c in pendentes]
    )
    await con.execute("update equipes set encerrada_em = clock_timestamp() where id = $1", equipe.equipe_id)
    # Pelo comando de operação, sem autor.
    await con.execute(
        "update vinculos set encerrado_em = clock_timestamp(), encerrado_por = $2"
        " where equipe_id = $1 and encerrado_em is null",
        equipe.equipe_id,
        quem.usuario_id if quem else None,
    )
    await _auditar(con, equipe, "equipe.desfazer")
    return sem_dono


async def desfazer_equipe(pool: Pool, chaves: Chaves, equipe_id: UUID, quem: Acesso | None = None) -> int:
    """Devolve os documentos, com o conteúdo atual, e encerra a equipe. Repetir não muda nada.

    Com `quem`, só a representante sem colegas pode. Sem, é o comando de operação, que desfaz em qualquer caso.
    Devolve quantos documentos sem dono presente ficaram com a representante.
    """
    # O ator das versões gravadas: no comando, não há sessão.
    ator = quem.sessao_hash if quem else "desfazer-equipe"
    await conferir_chave_mestra(pool, chaves)
    for _ in range(_TENTATIVAS):
        async with conexao(pool) as con:
            pessoas = await _participacoes(con, equipe_id)
        if not pessoas or (quem and quem.usuario_id not in pessoas):
            return 0
        equipe = await abrir_conta_da_equipe(pool, chaves, equipe_id, None)
        contas = {id_: await abrir_conta_pessoal(pool, chaves, Acesso(id_, ator)) for id_ in pessoas}
        async with conexao(pool) as con, con.transaction(isolation="read_committed"):
            sem_dono = await _desfazer(con, chaves, equipe, contas, quem)
        if sem_dono is not None:
            return sem_dono
    raise em_andamento(1)
