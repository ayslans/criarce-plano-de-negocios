"""Planos cifrados por conta, com versões e gravação idempotente."""

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, replace
from typing import Any

import asyncpg

from criarce.banco import Conexao, Pool, com_conta
from criarce.erros import IdempotenciaError, PlanoNaoEncontrado, em_andamento
from criarce.idempotencia import (
    Divergente,
    Efeito,
    EmAndamento,
    Gravado,
    Pedido,
    Pendente,
    Recusa,
    auditar_recusa,
    executar,
    ja_gravado,
)
from criarce.login.sessoes import Acesso
from criarce.planos.schema import (
    SECOES,
    Plano,
    id_valido,
    plano_padrao,
    proxima_atualizacao,
    resumo_do_plano,
    serializar,
)
from criarce.seguranca.canonico import hash_entidade
from criarce.seguranca.chaves import Chaves, natural_key_hash
from criarce.seguranca.conta import Conta, abrir_conta, abrir_conta_pessoal, conferir_chave_mestra, na_conta_atual
from criarce.seguranca.envelope import abrir_json, selar_json

_TIPO = "plano"
_PAYLOAD = '{"versaoSchema": 1}'
_NAO_ENCONTRADO = Recusa("plano_nao_encontrado", 404)


@dataclass(frozen=True)
class PlanoLido:
    entity_id: uuid.UUID
    versao: int
    plano: Plano


# A versão entra para que um envelope antigo não abra no lugar de um novo.
def _contexto(conta: Conta, natural: str, versao: int) -> str:
    return f"{conta.account_hash}|{natural}|{versao}"


def _abrir(conta: Conta, linha: asyncpg.Record) -> Any:
    contexto = _contexto(conta, linha["natural_key_hash"], linha["versao"])
    return abrir_json(linha["pii_envelope"] or b"", conta.dek, contexto)


# O id entra e as datas não: planos distintos nunca colidem, e regravar o mesmo conteúdo dá a mesma impressão.
def _impressao(conta: Conta, documento: dict[str, Any]) -> str:
    conteudo = {campo: valor for campo, valor in documento.items() if campo not in ("criadoEm", "atualizadoEm")}
    return hash_entidade(conta.dek, _TIPO, conteudo)


# O alias vem antes: o id de um plano substituído leva ao canônico.
async def _localizar(
    con: Conexao, conta: Conta, chaves: Chaves, plano_id: str, *, travar: bool, status: str = "active"
) -> asyncpg.Record | None:
    natural = natural_key_hash(chaves, _TIPO, plano_id)
    canonico = await con.fetchval(
        "select canonical_entity_id from entities.entity_aliases"
        " where account_hash = $1 and entity_type = $2 and alias_natural_key_hash = $3",
        conta.account_hash,
        _TIPO,
        natural,
    )
    return await con.fetchrow(
        "select entity_id, natural_key_hash, canonical_fingerprint, pii_envelope, current_version as versao"
        " from entities.entity_registry where account_hash = $1 and entity_type = $2 and status = $3"
        f" and {'entity_id' if canonico else 'natural_key_hash'} = $4{' for update' if travar else ''}",
        conta.account_hash,
        _TIPO,
        status,
        canonico or natural,
    )


async def ler_plano(
    con: Conexao, conta: Conta, chaves: Chaves, plano_id: str, *, travar: bool = False
) -> PlanoLido | None:
    linha = await _localizar(con, conta, chaves, plano_id, travar=travar)
    return PlanoLido(linha["entity_id"], linha["versao"], Plano.model_validate(_abrir(conta, linha))) if linha else None


async def foi_removido(con: Conexao, conta: Conta, chaves: Chaves, plano_id: str) -> bool:
    return await _localizar(con, conta, chaves, plano_id, travar=False, status="tombstoned") is not None


async def gravar_plano(
    con: Conexao, conta: Conta, chaves: Chaves, plano: Plano, status: int, motivo_remocao: str | None = None
) -> Efeito:
    """Cria ou versiona. `plano.id` deve ser o id canônico, como `ler_plano` o devolve.

    Com `motivo_remocao`, a nova versão é o tombstone: o conteúdo fica guardado, e o plano deixa de ser lido.
    """
    situacao = "tombstoned" if motivo_remocao else "active"
    atual = await _localizar(con, conta, chaves, plano.id, travar=True)
    entity_id: uuid.UUID = atual["entity_id"] if atual else uuid.uuid4()
    versao: int = atual["versao"] + 1 if atual else 1
    natural: str = atual["natural_key_hash"] if atual else natural_key_hash(chaves, _TIPO, plano.id)
    documento = serializar(plano)
    impressao = _impressao(conta, documento)
    conteudo = (impressao, _PAYLOAD, selar_json(documento, conta.dek, _contexto(conta, natural, versao)))

    if atual:
        await con.execute(
            "update entities.entity_registry set canonical_fingerprint = $3, payload_jsonb = $4, pii_envelope = $5,"
            " current_version = $6, status = $7, tombstone_reason = $8 where account_hash = $1 and entity_id = $2",
            conta.account_hash,
            entity_id,
            *conteudo,
            versao,
            situacao,
            motivo_remocao,
        )
    else:
        await con.execute(
            "insert into entities.entity_registry (account_hash, entity_id, canonical_fingerprint, payload_jsonb,"
            " pii_envelope, entity_type, natural_key_hash) values ($1, $2, $3, $4, $5, $6, $7)",
            conta.account_hash,
            entity_id,
            *conteudo,
            _TIPO,
            natural,
        )
    await con.execute(
        "insert into entities.entity_versions (account_hash, entity_id, canonical_fingerprint, payload_jsonb,"
        " pii_envelope, version, status_at_version, created_by_actor) values ($1, $2, $3, $4, $5, $6, $7, $8)",
        conta.account_hash,
        entity_id,
        *conteudo,
        versao,
        situacao,
        conta.ator_id,
    )
    return Efeito(entity_id, versao, status, atual["canonical_fingerprint"] if atual else None, impressao)


# A resposta sai da versão que o pedido gravou: no replay, o plano pode já ter mudado.
async def _ler_versao(con: Conexao, conta: Conta, entity_id: uuid.UUID, versao: int) -> Plano:
    linha = await con.fetchrow(
        "select e.natural_key_hash, v.version as versao, v.pii_envelope from entities.entity_versions v"
        " join entities.entity_registry e on e.account_hash = v.account_hash and e.entity_id = v.entity_id"
        " where v.account_hash = $1 and v.entity_id = $2 and v.version = $3",
        conta.account_hash,
        entity_id,
        versao,
    )
    assert linha
    return Plano.model_validate(_abrir(conta, linha))


def _erro(r: Recusa | Pendente | EmAndamento | Divergente) -> Exception:
    if isinstance(r, Pendente):
        return IdempotenciaError(202, "Esta gravação aguarda aprovação.")
    if isinstance(r, EmAndamento):
        return em_andamento(r.esperar_s)
    if isinstance(r, Divergente):
        return IdempotenciaError(409, "Esta chave de idempotência já foi usada com outro conteúdo.")
    if r.motivo == _NAO_ENCONTRADO.motivo:
        return PlanoNaoEncontrado()
    return IdempotenciaError(409, "Esta gravação não pode ser repetida com a mesma chave.")


class RepositorioPlanos:
    def __init__(self, pool: Pool, chaves: Chaves, acesso: Acesso | None = None) -> None:
        self._pool = pool
        self._chaves = chaves
        self._acesso = acesso

    async def _entrar(self) -> Conta:
        await conferir_chave_mestra(self._pool, self._chaves)
        return await abrir_conta(self._pool, self._chaves, self._acesso)

    async def _gravar(self, pedido: Pedido, efeito: Callable[[Conexao, Conta], Awaitable[Efeito | Recusa]]) -> Plano:
        async def na_conta(conta: Conta) -> Plano:
            # Reenvio de quem entrou na equipe com a resposta perdida: a passagem já levou o que a chave gravou
            # na conta pessoal, e executar de novo daria outro plano ou desfaria a edição de um colega.
            if conta.equipe_id:
                pessoal = await abrir_conta_pessoal(self._pool, self._chaves, self._acesso)
                if feito := await ja_gravado(self._pool, pessoal, pedido):
                    return await self._resposta(pessoal, feito)
            r = await executar(self._pool, conta, pedido, lambda con: efeito(con, conta))
            if not isinstance(r, Gravado):
                raise _erro(r)
            return await self._resposta(conta, r)

        return await na_conta_atual(self._entrar, na_conta)

    async def _resposta(self, conta: Conta, r: Gravado) -> Plano:
        async with com_conta(self._pool, conta.account_hash) as con:
            return await _ler_versao(con, conta, r.entity_id, r.versao)

    async def listar(self) -> list[dict[str, str]]:
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            linhas = await con.fetch(
                "select natural_key_hash, current_version as versao, pii_envelope from entities.entity_registry"
                " where account_hash = $1 and entity_type = $2 and status = 'active'",
                conta.account_hash,
                _TIPO,
            )
        # Sem o schema: o resumo só usa campos que todo plano gravado tem, e validar cada plano inteiro custaria mais.
        resumos = [resumo_do_plano(_abrir(conta, linha)) for linha in linhas]
        return sorted(resumos, key=lambda resumo: resumo["atualizadoEm"], reverse=True)

    async def obter(self, plano_id: str) -> Plano | None:
        if not id_valido(plano_id):
            return None
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            lido = await ler_plano(con, conta, self._chaves, plano_id)
        return lido.plano if lido else None

    async def criar(self, nome: str, chave: str | None = None) -> Plano:
        plano = plano_padrao(nome)
        pedido = Pedido("plano.criar", chave or str(uuid.uuid4()), {"nome": nome})
        return await self._gravar(pedido, lambda con, conta: gravar_plano(con, conta, self._chaves, plano, 201))

    async def salvar_secao(self, plano_id: str, secao: str, dados: object, chave: str | None = None) -> Plano:
        valor = SECOES[secao].validate_python(dados)
        if not id_valido(plano_id):
            raise PlanoNaoEncontrado
        conteudo = {"id": plano_id, "secao": secao, "dados": serializar(valor)}

        async def efeito(con: Conexao, conta: Conta) -> Efeito | Recusa:
            # A trava vem antes da leitura: gravações do mesmo plano se enfileiram e nenhuma seção se perde.
            atual = await ler_plano(con, conta, self._chaves, plano_id, travar=True)
            if not atual:
                return _NAO_ENCONTRADO
            novo = {secao: valor, "atualizadoEm": proxima_atualizacao(atual.plano.atualizadoEm)}
            gravado = await gravar_plano(con, conta, self._chaves, atual.plano.model_copy(update=novo), 200)
            return replace(gravado, delta={"secao": secao})

        return await self._gravar(Pedido("plano.salvar_secao", chave or str(uuid.uuid4()), conteudo), efeito)

    async def recusar(self, acao: str, motivo: str, chave: str) -> None:
        """Registra na auditoria um pedido recusado antes de chegar à gravação."""
        await auditar_recusa(self._pool, await self._entrar(), acao, motivo, chave)
