"""A equipe de uma startup: leitura, criação e encerramento.

Toda conta é aberta antes da transação, que usa uma só conexão. Com as travas, o que foi lido antes é conferido de novo,
e a operação recomeça se mudou.
"""

from typing import Literal
from uuid import UUID, uuid4

import asyncpg
from pydantic import BaseModel

from criarce.auditoria import registrar_ato
from criarce.banco import Conexao, Pool, assumir_conta, conexao, voltar_ao_app
from criarce.convites.repositorio import Convite
from criarce.equipes.nome import abrir_nome, abrir_perfil, selar_nome, selar_perfil
from criarce.equipes.passagem import levar_documentos, repartir_documentos
from criarce.erros import Conflito, em_andamento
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
        convites=[] if representante else None,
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
    await registrar_ato(
        con, equipe.account_hash, "equipe.criar", equipe=str(equipe.equipe_id), participacao=str(participacao_id)
    )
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
async def _desfazer(con: Conexao, chaves: Chaves, equipe: Conta, contas: dict[UUID, Conta]) -> int | None:
    assert equipe.equipe_id
    nome: bytes = await con.fetchval("select nome_envelope from equipes where id = $1 for update", equipe.equipe_id)
    pendentes = await con.fetch(
        "select id from convites where equipe_id = $1 and aceito_em is null and cancelado_em is null"
        " order by id for update",
        equipe.equipe_id,
    )
    await travar_pessoas(con, contas)
    participacoes = await _participacoes(con, equipe.equipe_id)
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
    await registrar_ato(con, equipe.account_hash, "equipe.desfazer", equipe=str(equipe.equipe_id))
    return sem_dono


async def desfazer_equipe(pool: Pool, chaves: Chaves, equipe_id: UUID) -> int:
    """Devolve os documentos, com o conteúdo atual, e encerra a equipe. Repetir não muda nada.

    Devolve quantos documentos sem dono presente ficaram com a representante.
    """
    await conferir_chave_mestra(pool, chaves)
    for _ in range(_TENTATIVAS):
        async with conexao(pool) as con:
            pessoas = await _participacoes(con, equipe_id)
        if not pessoas:
            return 0
        equipe = await abrir_conta_da_equipe(pool, chaves, equipe_id, None)
        # O segundo valor é o ator das versões gravadas: não há sessão de cada pessoa.
        contas = {id_: await abrir_conta_pessoal(pool, chaves, Acesso(id_, "desfazer-equipe")) for id_ in pessoas}
        async with conexao(pool) as con, con.transaction(isolation="read_committed"):
            sem_dono = await _desfazer(con, chaves, equipe, contas)
        if sem_dono is not None:
            return sem_dono
    raise em_andamento(1)
