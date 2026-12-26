"""Guarda cifrada dos documentos de uma conta, com versões. O conteúdo é o de cada tipo e não é interpretado aqui.

As funções rodam na transação de quem chama, com a conta em que leem ou gravam já assumida.
"""

import uuid
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from typing import Any

import asyncpg

from criarce.banco import Conexao, assumir_conta, voltar_ao_app
from criarce.documentos.ciclo import exigir_editavel
from criarce.erros import CopiaDivergente
from criarce.idempotencia import Efeito
from criarce.seguranca.canonico import hash_entidade
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import Conta, sujeito_da_equipe
from criarce.seguranca.envelope import abrir_json, selar_json

_PAYLOAD = '{"versaoSchema": 1}'


@dataclass(frozen=True)
class Documento:
    """Um documento como está gravado, sem passar pelo schema, que descartaria o que não conhece."""

    tipo: str
    entity_id: uuid.UUID
    versao: int
    conteudo: dict[str, Any] = field(repr=False)


# A versão entra para que um envelope antigo não abra no lugar de um novo.
def _contexto(conta: Conta, natural: str, versao: int) -> str:
    return f"{conta.account_hash}|{natural}|{versao}"


def abrir_linha(conta: Conta, linha: asyncpg.Record) -> Any:
    """Pede `natural_key_hash`, `versao` e `pii_envelope`, do registro ou do histórico."""
    contexto = _contexto(conta, linha["natural_key_hash"], linha["versao"])
    return abrir_json(linha["pii_envelope"] or b"", conta.dek, contexto)


# O id entra e as datas não: planos distintos nunca colidem, e regravar o mesmo conteúdo dá a mesma impressão.
def impressao(conta: Conta, tipo: str, documento: dict[str, Any]) -> str:
    conteudo = {campo: valor for campo, valor in documento.items() if campo not in ("criadoEm", "atualizadoEm")}
    return hash_entidade(conta.dek, tipo, conteudo)


# O alias vem antes: o id de um plano substituído leva ao canônico.
async def localizar(
    con: Conexao, conta: str, tipo: str, natural: str, *, travar: bool, status: Sequence[str] = ("active",)
) -> asyncpg.Record | None:
    canonico = await con.fetchval(
        "select canonical_entity_id from entities.entity_aliases"
        " where account_hash = $1 and entity_type = $2 and alias_natural_key_hash = $3",
        conta,
        tipo,
        natural,
    )
    return await con.fetchrow(
        "select entity_id, natural_key_hash, canonical_fingerprint, pii_envelope, current_version as versao"
        " from entities.entity_registry where account_hash = $1 and entity_type = $2 and status = any($3)"
        f" and {'entity_id' if canonico else 'natural_key_hash'} = $4{' for update' if travar else ''}",
        conta,
        tipo,
        status,
        canonico or natural,
    )


async def linhas_ativas(con: Conexao, conta: Conta, tipo: str, *, travar: bool = False) -> list[asyncpg.Record]:
    return await con.fetch(
        "select entity_id, natural_key_hash, current_version as versao, pii_envelope from entities.entity_registry"
        " where account_hash = $1 and entity_type = $2 and status = 'active'"
        f" order by entity_id{' for update' if travar else ''}",
        conta.account_hash,
        tipo,
    )


async def ler_ativos(con: Conexao, conta: Conta, tipo: str) -> list[Documento]:
    """Todos os ativos deste tipo, travados até o fim da transação."""
    linhas = await linhas_ativas(con, conta, tipo, travar=True)
    return [Documento(tipo, linha["entity_id"], linha["versao"], abrir_linha(conta, linha)) for linha in linhas]


async def tem_ativo(con: Conexao, conta: str, tipo: str) -> bool:
    """Só a existência, para quem não pode ler o documento. Assume a conta e volta ao papel do app."""
    await assumir_conta(con, "app_agent_rw", conta)
    tem: bool = await con.fetchval(
        "select exists (select from entities.entity_registry"
        " where account_hash = $1 and entity_type = $2 and status = 'active')",
        conta,
        tipo,
    )
    await voltar_ao_app(con)
    return tem


# A resposta de uma gravação sai da versão que ela criou: no replay, o documento pode já ter mudado.
async def ler_versao(con: Conexao, conta: Conta, entity_id: uuid.UUID, versao: int) -> Any | None:
    linha = await con.fetchrow(
        "select e.natural_key_hash, v.version as versao, v.pii_envelope from entities.entity_versions v"
        " join entities.entity_registry e on e.account_hash = v.account_hash and e.entity_id = v.entity_id"
        " where v.account_hash = $1 and v.entity_id = $2 and v.version = $3",
        conta.account_hash,
        entity_id,
        versao,
    )
    return abrir_linha(conta, linha) if linha else None


type _Gravacao = tuple[str, str, bytes]


# Impressão, payload e envelope, na ordem em que o registro e o histórico os recebem.
def _selar(conta: Conta, tipo: str, natural: str, versao: int, conteudo: dict[str, Any]) -> _Gravacao:
    envelope = selar_json(conteudo, conta.dek, _contexto(conta, natural, versao))
    return impressao(conta, tipo, conteudo), _PAYLOAD, envelope


async def _inserir(
    con: Conexao, conta: Conta, tipo: str, entity_id: uuid.UUID, natural: str, versao: int, gravacao: _Gravacao
) -> None:
    await con.execute(
        "insert into entities.entity_registry (account_hash, entity_id, canonical_fingerprint, payload_jsonb,"
        " pii_envelope, entity_type, natural_key_hash, current_version) values ($1, $2, $3, $4, $5, $6, $7, $8)",
        conta.account_hash,
        entity_id,
        *gravacao,
        tipo,
        natural,
        versao,
    )


async def _registrar_versao(
    con: Conexao, conta: Conta, entity_id: uuid.UUID, versao: int, situacao: str, gravacao: _Gravacao
) -> None:
    await con.execute(
        "insert into entities.entity_versions (account_hash, entity_id, canonical_fingerprint, payload_jsonb,"
        " pii_envelope, version, status_at_version, created_by_actor) values ($1, $2, $3, $4, $5, $6, $7, $8)",
        conta.account_hash,
        entity_id,
        *gravacao,
        versao,
        situacao,
        conta.ator_id,
    )


async def criar(con: Conexao, conta: Conta, tipo: str, natural: str, conteudo: dict[str, Any], status: int) -> Efeito:
    """Só cria: se já há um ativo com esta chave natural, o índice recusa."""
    entity_id = uuid.uuid4()
    gravacao = _selar(conta, tipo, natural, 1, conteudo)
    await _inserir(con, conta, tipo, entity_id, natural, 1, gravacao)
    await _registrar_versao(con, conta, entity_id, 1, "active", gravacao)
    return Efeito(entity_id, 1, status, None, gravacao[0])


async def gravar(
    con: Conexao,
    conta: Conta,
    tipo: str,
    natural: str,
    conteudo: dict[str, Any],
    status: int,
    motivo_remocao: str | None = None,
) -> Efeito:
    """Cria ou versiona o documento com esta chave natural.

    Com `motivo_remocao`, a nova versão é o tombstone: o conteúdo fica guardado, e o documento deixa de ser lido.
    Lança `Conflito` se ele está em avaliação ou aceito.
    """
    atual = await localizar(con, conta.account_hash, tipo, natural, travar=True)
    if not atual:
        return await criar(con, conta, tipo, natural, conteudo, status)
    await exigir_editavel(con, conta.account_hash, atual["entity_id"])
    entity_id: uuid.UUID = atual["entity_id"]
    versao: int = atual["versao"] + 1
    situacao = "tombstoned" if motivo_remocao else "active"
    gravacao = _selar(conta, tipo, atual["natural_key_hash"], versao, conteudo)
    await con.execute(
        "update entities.entity_registry set canonical_fingerprint = $3, payload_jsonb = $4, pii_envelope = $5,"
        " current_version = $6, status = $7, tombstone_reason = $8 where account_hash = $1 and entity_id = $2",
        conta.account_hash,
        entity_id,
        *gravacao,
        versao,
        situacao,
        motivo_remocao,
    )
    await _registrar_versao(con, conta, entity_id, versao, situacao, gravacao)
    return Efeito(entity_id, versao, status, atual["canonical_fingerprint"], gravacao[0])


async def arquivar(con: Conexao, conta: Conta, documentos: Iterable[Documento]) -> None:
    """Deixam de ser lidos, e nada é apagado: `archived` volta a `active`, ao contrário de `tombstoned`."""
    await con.execute(
        "update entities.entity_registry set status = 'archived' where account_hash = $1 and entity_id = any($2)",
        conta.account_hash,
        [documento.entity_id for documento in documentos],
    )


# Relê o que ficou no banco. Qualquer diferença desfaz a transação inteira.
async def conferir(con: Conexao, conta: Conta, esperado: Documento) -> None:
    linha = await con.fetchrow(
        "select r.natural_key_hash, r.current_version as versao, r.pii_envelope from entities.entity_registry r"
        " join entities.entity_versions v on v.account_hash = r.account_hash and v.entity_id = r.entity_id"
        " and v.version = r.current_version and v.pii_envelope = r.pii_envelope"
        " where r.account_hash = $1 and r.entity_id = $2 and r.status = 'active'",
        conta.account_hash,
        esperado.entity_id,
    )
    if not linha or linha["versao"] != esperado.versao or abrir_linha(conta, linha) != esperado.conteudo:
        raise CopiaDivergente


async def inserir_copia(con: Conexao, conta: Conta, natural: str, copia: Documento) -> None:
    """Começa na versão da origem, que segue com o histórico anterior."""
    gravacao = _selar(conta, copia.tipo, natural, copia.versao, copia.conteudo)
    await _inserir(con, conta, copia.tipo, copia.entity_id, natural, copia.versao, gravacao)
    await _registrar_versao(con, conta, copia.entity_id, copia.versao, "active", gravacao)
    await conferir(con, conta, copia)


async def ler_original(con: Conexao, conta: Conta, copia_id: uuid.UUID) -> uuid.UUID | None:
    """De qual documento pessoal veio esta cópia, se a própria pessoa a trouxe na participação atual."""
    original: uuid.UUID | None = await con.fetchval(
        "select p.origem_entity_id from equipe_passagens p join equipe_pessoas e on e.id = p.participacao_id"
        " where p.destino_entity_id = $1 and e.usuario_id = $2 and e.saida_em is null",
        copia_id,
        conta.usuario_id,
    )
    return original


async def da_equipe_deixada(
    con: Conexao,
    conta: Conta,
    chaves: Chaves,
    entity_id: uuid.UUID,
    operacao: str | None = None,
    gravacoes: Sequence[str] = (),
) -> bool:
    """Se o documento, ou uma destas gravações, é de uma equipe que a pessoa deixou. Só consulta identificadores."""
    deixadas = await con.fetch(
        "select distinct equipe_id from equipe_pessoas"
        " where usuario_id = $1 and saida_em is not null and equipe_id is distinct from $2",
        conta.usuario_id,
        conta.equipe_id,
    )
    achou = False
    for linha in deixadas:
        da_equipe = account_hash(chaves, sujeito_da_equipe(linha["equipe_id"]))
        await assumir_conta(con, "app_agent_rw", da_equipe)
        achou = achou or await con.fetchval(
            "select exists (select from entities.entity_registry where account_hash = $1 and entity_id = $2)"
            " or exists (select from idempotency.keys where account_hash = $1 and operation = $3"
            " and idempotency_key = any($4))",
            da_equipe,
            entity_id,
            operacao,
            list(gravacoes),
        )
    await assumir_conta(con, "app_agent_rw", conta.account_hash)
    return achou
