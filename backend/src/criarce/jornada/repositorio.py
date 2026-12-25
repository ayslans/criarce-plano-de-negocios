"""A jornada de cada conta: uma linha, cifrada com a chave da conta.

A da pessoa guarda perfil e trilha. A da equipe guarda só cidade e trilha: a startup fica em `equipes`, e o nome e a
função de cada pessoa, na participação dela. Quem sai da equipe volta à própria linha.
"""

from dataclasses import dataclass
from uuid import UUID

from criarce.banco import Conexao, Pool, assumir_conta, com_conta, conexao
from criarce.equipes.nome import abrir_nome, selar_nome, selar_perfil
from criarce.jornada.schema import DadosDaEquipe, Jornada
from criarce.login.sessoes import Acesso
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import (
    Conta,
    abrir_conta,
    abrir_conta_pessoal,
    conferir_chave_mestra,
    na_conta_atual,
    travar_participacao,
)
from criarce.seguranca.envelope import abrir_json, selar_json


@dataclass(frozen=True)
class Leitura:
    jornada: Jornada | None
    equipe: DadosDaEquipe | None


def _contexto(conta: Conta) -> str:
    return f"{conta.account_hash}|jornada"


# As duas pedem o papel e a conta já assumidos na transação.
async def ler_linha(con: Conexao, conta: Conta) -> object:
    envelope: bytes | None = await con.fetchval(
        "select pii_envelope from entities.jornadas where account_hash = $1", conta.account_hash
    )
    return None if envelope is None else abrir_json(envelope, conta.dek, _contexto(conta))


async def gravar_linha(con: Conexao, conta: Conta, valor: object) -> None:
    await con.execute(
        "insert into entities.jornadas (account_hash, pii_envelope) values ($1, $2)"
        " on conflict (account_hash) do update set pii_envelope = excluded.pii_envelope",
        conta.account_hash,
        selar_json(valor, conta.dek, _contexto(conta)),
    )


# Pede a conta da equipe. A startup fica em `equipes`.
async def gravar_da_equipe(con: Conexao, conta: Conta, dados: DadosDaEquipe) -> None:
    await gravar_linha(con, conta, dados.model_dump(include={"cidade", "trilha"}))


# Também pede a conta da equipe.
async def ler_da_equipe(con: Conexao, conta: Conta, startup: str) -> DadosDaEquipe:
    linha = await ler_linha(con, conta)
    # Toda equipe nasce com nome, cidade e trilha.
    assert isinstance(linha, dict)
    return DadosDaEquipe.model_validate({**linha, "startup": startup})


# O perfil de `jornada` com a startup, a cidade e a trilha de `dona`.
def com_dados(jornada: Jornada, dona: DadosDaEquipe) -> Jornada:
    perfil = jornada.perfil.model_copy(update={"startup": dona.startup, "cidade": dona.cidade})
    return Jornada(perfil=perfil, trilha=dona.trilha)


def dados_da_equipe(jornada: Jornada) -> DadosDaEquipe:
    return DadosDaEquipe(startup=jornada.perfil.startup, cidade=jornada.perfil.cidade, trilha=jornada.trilha)


class RepositorioJornada:
    def __init__(self, pool: Pool, chaves: Chaves, acesso: Acesso | None) -> None:
        self._pool = pool
        self._chaves = chaves
        self._acesso = acesso

    async def _entrar(self) -> Conta:
        await conferir_chave_mestra(self._pool, self._chaves)
        return await abrir_conta(self._pool, self._chaves, self._acesso)

    async def _pessoal(self) -> Conta:
        return await abrir_conta_pessoal(self._pool, self._chaves, self._acesso)

    async def ler(self) -> Leitura:
        conta = await self._entrar()
        pessoal = await self._pessoal() if conta.equipe_id else conta
        # Uma só fotografia: a startup e a cidade vêm de tabelas diferentes, e um colega pode estar gravando as duas.
        async with conexao(self._pool) as con, con.transaction(isolation="repeatable_read"):
            equipe = None
            if conta.equipe_id:
                nome = await con.fetchval("select nome_envelope from equipes where id = $1", conta.equipe_id)
                await assumir_conta(con, "app_agent_rw", conta.account_hash)
                equipe = await ler_da_equipe(con, conta, abrir_nome(self._chaves, conta.equipe_id, nome))
            await assumir_conta(con, "app_agent_rw", pessoal.account_hash)
            linha = await ler_linha(con, pessoal)
        jornada = None if linha is None else Jornada.model_validate(linha)
        return Leitura(com_dados(jornada, equipe) if jornada and equipe else jornada, equipe)

    async def gravar(self, jornada: Jornada) -> Jornada:
        """Devolve a jornada como ficou: sem trilha no pedido, a da equipe permanece."""
        entrou_agora = False

        async def na_conta(conta: Conta) -> Jornada:
            nonlocal entrou_agora
            if conta.equipe_id:
                return await self._gravar_na_equipe(conta, conta.equipe_id, jornada, entrou_agora)
            # Uma segunda tentativa só acontece porque a pessoa entrou em uma equipe durante esta.
            entrou_agora = True
            async with com_conta(self._pool, conta.account_hash) as con:
                await travar_participacao(con, conta)
                await gravar_linha(con, conta, jornada.model_dump())
            return jornada

        return await na_conta_atual(self._entrar, na_conta)

    async def _gravar_na_equipe(self, conta: Conta, equipe_id: UUID, enviada: Jornada, entrou_agora: bool) -> Jornada:
        pessoal = await self._pessoal()
        async with conexao(self._pool) as con, con.transaction(isolation="read_committed"):
            # A linha da equipe vem antes da pessoa, como em toda transação que usa as duas.
            nome = await con.fetchval("select nome_envelope from equipes where id = $1 for update", equipe_id)
            await travar_participacao(con, conta)
            papel = await con.fetchval(
                "update equipe_pessoas set perfil_envelope = $2 where usuario_id = $1 and saida_em is null"
                " returning papel",
                conta.usuario_id,
                selar_perfil(conta, enviada.perfil),
            )
            # Quem chegou a uma equipe pronta preencheu a jornada sem ver a dela: só o perfil vale.
            # A representante acabou de criar a equipe, e o que enviou vale inteiro.
            so_perfil = entrou_agora and papel == "integrante"
            if not so_perfil:
                await con.execute(
                    "update equipes set nome_envelope = $2 where id = $1",
                    equipe_id,
                    selar_nome(self._chaves, equipe_id, enviada.perfil.startup),
                )
            await assumir_conta(con, "app_agent_rw", conta.account_hash)
            equipe = await ler_da_equipe(con, conta, abrir_nome(self._chaves, equipe_id, nome))
            completa = enviada.model_copy(update={"trilha": enviada.trilha or equipe.trilha})
            gravada = com_dados(enviada, equipe) if so_perfil else completa
            if (gravada.perfil.cidade, gravada.trilha) != (equipe.cidade, equipe.trilha):
                await gravar_da_equipe(con, conta, dados_da_equipe(gravada))

            await assumir_conta(con, "app_agent_rw", pessoal.account_hash)
            linha = await ler_linha(con, pessoal)
            propria = enviada if so_perfil else completa
            # Enviada antes de entrar, a jornada é toda da pessoa. Já na equipe, os dados próprios dela permanecem.
            if linha is not None and not so_perfil:
                propria = com_dados(completa, dados_da_equipe(Jornada.model_validate(linha)))
            await gravar_linha(con, pessoal, propria.model_dump())
        return gravada

    async def nome_sugerido(self) -> str | None:
        if not self._acesso:
            return None
        async with conexao(self._pool) as con:
            nome: str | None = await con.fetchval("select name from users where id = $1", self._acesso.usuario_id)
        return (nome or "").strip(ESPACOS_JS)[:120] or None
