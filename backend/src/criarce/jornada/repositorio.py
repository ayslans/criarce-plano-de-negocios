"""A jornada de cada conta: uma linha, cifrada com a chave da conta."""

from criarce.banco import Pool, com_conta, conexao
from criarce.jornada.schema import Jornada
from criarce.login.sessoes import Acesso
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, abrir_conta, conferir_chave_mestra
from criarce.seguranca.envelope import abrir_json, selar_json


def _contexto(conta: Conta) -> str:
    return f"{conta.account_hash}|jornada"


class RepositorioJornada:
    def __init__(self, pool: Pool, chaves: Chaves, acesso: Acesso | None) -> None:
        self._pool = pool
        self._chaves = chaves
        self._acesso = acesso

    async def _entrar(self) -> Conta:
        await conferir_chave_mestra(self._pool, self._chaves)
        return await abrir_conta(self._pool, self._chaves, self._acesso)

    async def ler(self) -> Jornada | None:
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            envelope: bytes | None = await con.fetchval(
                "select pii_envelope from entities.jornadas where account_hash = $1", conta.account_hash
            )
        if envelope is None:
            return None
        return Jornada.model_validate(abrir_json(envelope, conta.dek, _contexto(conta)))

    async def gravar(self, jornada: Jornada) -> Jornada:
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            await con.execute(
                "insert into entities.jornadas (account_hash, pii_envelope) values ($1, $2)"
                " on conflict (account_hash) do update set pii_envelope = excluded.pii_envelope",
                conta.account_hash,
                selar_json(jornada.model_dump(), conta.dek, _contexto(conta)),
            )
        return jornada

    async def nome_sugerido(self) -> str | None:
        if not self._acesso:
            return None
        async with conexao(self._pool) as con:
            nome: str | None = await con.fetchval("select name from users where id = $1", self._acesso.usuario_id)
        return (nome or "").strip(ESPACOS_JS)[:120] or None
