"""Planos cifrados por conta, com versões e gravação idempotente."""

import uuid
from collections.abc import Awaitable, Callable, Iterable, Sequence
from dataclasses import dataclass, field, replace
from typing import Any

import asyncpg

from criarce.banco import Conexao, Pool, assumir_conta, com_conta
from criarce.erros import CopiaDivergente, IdempotenciaError, PlanoNaoEncontrado, em_andamento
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
from criarce.seguranca.chaves import Chaves, account_hash, natural_key_hash
from criarce.seguranca.conta import Conta, abrir_conta, abrir_conta_pessoal, conferir_chave_mestra, na_conta_atual
from criarce.seguranca.envelope import abrir_json, selar_json

_TIPO = "plano"
_PAYLOAD = '{"versaoSchema": 1}'
_NAO_ENCONTRADO = Recusa("plano_nao_encontrado", 404)
_ID_EM_USO = Recusa("id_em_uso", 409)
# Fixo: com outro valor, o reenvio de uma criação já feita daria outro plano.
_IDS = uuid.UUID("7d1c5f0e-2b94-4c1a-9a57-3e60d8b1f4a2")


@dataclass(frozen=True)
class PlanoLido:
    entity_id: uuid.UUID
    versao: int
    plano: Plano


@dataclass(frozen=True)
class Documento:
    """Um plano como está gravado, sem passar pelo schema, que descartaria o que não conhece."""

    entity_id: uuid.UUID
    versao: int
    conteudo: dict[str, Any] = field(repr=False)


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
    con: Conexao, conta: str, chaves: Chaves, plano_id: str, *, travar: bool, status: Sequence[str] = ("active",)
) -> asyncpg.Record | None:
    natural = natural_key_hash(chaves, _TIPO, plano_id)
    canonico = await con.fetchval(
        "select canonical_entity_id from entities.entity_aliases"
        " where account_hash = $1 and entity_type = $2 and alias_natural_key_hash = $3",
        conta,
        _TIPO,
        natural,
    )
    return await con.fetchrow(
        "select entity_id, natural_key_hash, canonical_fingerprint, pii_envelope, current_version as versao"
        " from entities.entity_registry where account_hash = $1 and entity_type = $2 and status = any($3)"
        f" and {'entity_id' if canonico else 'natural_key_hash'} = $4{' for update' if travar else ''}",
        conta,
        _TIPO,
        status,
        canonico or natural,
    )


def _lido(conta: Conta, linha: asyncpg.Record | None) -> PlanoLido | None:
    return PlanoLido(linha["entity_id"], linha["versao"], Plano.model_validate(_abrir(conta, linha))) if linha else None


async def ler_plano(
    con: Conexao, conta: Conta, chaves: Chaves, plano_id: str, *, travar: bool = False
) -> PlanoLido | None:
    return _lido(conta, await _localizar(con, conta.account_hash, chaves, plano_id, travar=travar))


# Removido, ou guardado porque foi levado para uma equipe.
async def foi_removido(con: Conexao, conta: Conta, chaves: Chaves, plano_id: str) -> bool:
    fora = ("tombstoned", "archived")
    return await _localizar(con, conta.account_hash, chaves, plano_id, travar=False, status=fora) is not None


# Na conta da equipe: a cópia do original que a pessoa trouxe na participação atual.
async def _ler_copia(con: Conexao, conta: Conta, original_id: uuid.UUID) -> PlanoLido | None:
    linha = await con.fetchrow(
        "select r.entity_id, r.natural_key_hash, r.pii_envelope, r.current_version as versao"
        " from equipe_passagens p join equipe_pessoas e on e.id = p.participacao_id"
        " join entities.entity_registry r on r.entity_id = p.destino_entity_id"
        " where p.origem_entity_id = $1 and e.usuario_id = $2 and e.saida_em is null"
        " and r.account_hash = $3 and r.status = 'active' for update of r",
        original_id,
        conta.usuario_id,
        conta.account_hash,
    )
    return _lido(conta, linha)


async def ler_trazido(con: Conexao, conta: Conta, chaves: Chaves, plano_id: str) -> PlanoLido | None:
    """O plano que tinha este id na conta pessoal, como está na equipe. Lá, o id pode ser outro, ou de outro plano."""
    if not conta.equipe_id:
        return None
    pessoal = account_hash(chaves, str(conta.usuario_id))
    await assumir_conta(con, "app_agent_rw", pessoal)
    original = await _localizar(con, pessoal, chaves, plano_id, travar=False, status=("archived",))
    await assumir_conta(con, "app_agent_rw", conta.account_hash)
    return await _ler_copia(con, conta, original["entity_id"]) if original else None


async def _linhas_ativas(con: Conexao, conta: Conta, *, travar: bool = False) -> list[asyncpg.Record]:
    return await con.fetch(
        "select entity_id, natural_key_hash, current_version as versao, pii_envelope from entities.entity_registry"
        " where account_hash = $1 and entity_type = $2 and status = 'active'"
        f" order by entity_id{' for update' if travar else ''}",
        conta.account_hash,
        _TIPO,
    )


type _Gravacao = tuple[str, str, bytes]


# Impressão, payload e envelope, na ordem em que o registro e o histórico os recebem.
def _selar(conta: Conta, natural: str, versao: int, documento: dict[str, Any]) -> _Gravacao:
    envelope = selar_json(documento, conta.dek, _contexto(conta, natural, versao))
    return _impressao(conta, documento), _PAYLOAD, envelope


async def _inserir(
    con: Conexao, conta: Conta, entity_id: uuid.UUID, natural: str, versao: int, gravacao: _Gravacao
) -> None:
    await con.execute(
        "insert into entities.entity_registry (account_hash, entity_id, canonical_fingerprint, payload_jsonb,"
        " pii_envelope, entity_type, natural_key_hash, current_version) values ($1, $2, $3, $4, $5, $6, $7, $8)",
        conta.account_hash,
        entity_id,
        *gravacao,
        _TIPO,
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


async def gravar_plano(
    con: Conexao, conta: Conta, chaves: Chaves, plano: Plano, status: int, motivo_remocao: str | None = None
) -> Efeito:
    """Cria ou versiona. `plano.id` deve ser o id canônico, como `ler_plano` o devolve.

    Com `motivo_remocao`, a nova versão é o tombstone: o conteúdo fica guardado, e o plano deixa de ser lido.
    """
    situacao = "tombstoned" if motivo_remocao else "active"
    atual = await _localizar(con, conta.account_hash, chaves, plano.id, travar=True)
    entity_id: uuid.UUID = atual["entity_id"] if atual else uuid.uuid4()
    versao: int = atual["versao"] + 1 if atual else 1
    natural: str = atual["natural_key_hash"] if atual else natural_key_hash(chaves, _TIPO, plano.id)
    gravacao = _selar(conta, natural, versao, serializar(plano))

    if atual:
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
    else:
        await _inserir(con, conta, entity_id, natural, versao, gravacao)
    await _registrar_versao(con, conta, entity_id, versao, situacao, gravacao)
    return Efeito(entity_id, versao, status, atual["canonical_fingerprint"] if atual else None, gravacao[0])


# As funções abaixo passam documentos entre contas, na transação e com as travas de quem chama. Cada uma pede a
# conta em que lê ou grava já assumida.


async def ler_ativos(con: Conexao, conta: Conta) -> list[Documento]:
    """Todos os planos ativos, travados até o fim da transação."""
    linhas = await _linhas_ativas(con, conta, travar=True)
    return [Documento(linha["entity_id"], linha["versao"], _abrir(conta, linha)) for linha in linhas]


async def arquivar(con: Conexao, conta: Conta, documentos: Iterable[Documento]) -> None:
    """Deixam de ser lidos, e nada é apagado: `archived` volta a `active`, ao contrário de `tombstoned`."""
    await con.execute(
        "update entities.entity_registry set status = 'archived' where account_hash = $1 and entity_id = any($2)",
        conta.account_hash,
        [documento.entity_id for documento in documentos],
    )


# Relê o que ficou no banco. Qualquer diferença desfaz a transação inteira.
async def _conferir(con: Conexao, conta: Conta, esperado: Documento) -> None:
    linha = await con.fetchrow(
        "select r.natural_key_hash, r.current_version as versao, r.pii_envelope from entities.entity_registry r"
        " join entities.entity_versions v on v.account_hash = r.account_hash and v.entity_id = r.entity_id"
        " and v.version = r.current_version and v.pii_envelope = r.pii_envelope"
        " where r.account_hash = $1 and r.entity_id = $2 and r.status = 'active'",
        conta.account_hash,
        esperado.entity_id,
    )
    if not linha or linha["versao"] != esperado.versao or _abrir(conta, linha) != esperado.conteudo:
        raise CopiaDivergente


async def receber_copia(
    con: Conexao, conta: Conta, chaves: Chaves, documento: Documento, *, id_novo: bool = False
) -> uuid.UUID:
    """Copia o documento para esta conta, com a mesma versão. O id do plano também muda se já houver um ativo com ele."""
    plano_id = documento.conteudo["id"]
    if id_novo or await _localizar(con, conta.account_hash, chaves, plano_id, travar=False):
        plano_id = str(uuid.uuid4())
    natural = natural_key_hash(chaves, _TIPO, plano_id)
    copia = Documento(uuid.uuid4(), documento.versao, {**documento.conteudo, "id": plano_id})
    gravacao = _selar(conta, natural, copia.versao, copia.conteudo)
    await _inserir(con, conta, copia.entity_id, natural, copia.versao, gravacao)
    await _registrar_versao(con, conta, copia.entity_id, copia.versao, "active", gravacao)
    await _conferir(con, conta, copia)
    return copia.entity_id


async def atualizar_original(
    con: Conexao, conta: Conta, chaves: Chaves, original_id: uuid.UUID, copia: Documento
) -> None:
    """Grava no original, já ativo, o conteúdo atual da cópia. O id do plano continua o do original."""
    linha = await con.fetchrow(
        "select natural_key_hash, current_version as versao, pii_envelope from entities.entity_registry"
        " where account_hash = $1 and entity_id = $2",
        conta.account_hash,
        original_id,
    )
    assert linha
    plano = Plano.model_validate({**copia.conteudo, "id": _abrir(conta, linha)["id"]})
    gravado = await gravar_plano(con, conta, chaves, plano, 200)
    await _conferir(con, conta, Documento(original_id, gravado.versao, serializar(plano)))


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

    # O efeito recebe também se a pessoa entrou na equipe durante o pedido, que começou na conta pessoal.
    async def _gravar(
        self, pedido: Pedido, efeito: Callable[[Conexao, Conta, bool], Awaitable[Efeito | Recusa]]
    ) -> Plano:
        tentativas = 0

        async def na_conta(conta: Conta) -> Plano:
            nonlocal tentativas
            tentativas += 1
            # Reenvio de quem entrou na equipe com a resposta perdida: a passagem já levou o que a chave gravou
            # na conta pessoal, e executar de novo daria outro plano ou desfaria a edição de um colega.
            if conta.equipe_id:
                pessoal = await abrir_conta_pessoal(self._pool, self._chaves, self._acesso)
                if feito := await ja_gravado(self._pool, pessoal, pedido):
                    return await self._resposta_na_equipe(conta, pessoal, feito)
            # Uma segunda tentativa só acontece porque a pessoa entrou em uma equipe durante a primeira.
            r = await executar(self._pool, conta, pedido, lambda con: efeito(con, conta, tentativas > 1))
            if not isinstance(r, Gravado):
                raise _erro(r)
            return await self._resposta(conta, r)

        return await na_conta_atual(self._entrar, na_conta)

    async def _resposta(self, conta: Conta, r: Gravado) -> Plano:
        async with com_conta(self._pool, conta.account_hash) as con:
            return await _ler_versao(con, conta, r.entity_id, r.versao)

    # O que a chave gravou, com o id que o plano tem na equipe.
    async def _resposta_na_equipe(self, equipe: Conta, pessoal: Conta, r: Gravado) -> Plano:
        plano = await self._resposta(pessoal, r)
        async with com_conta(self._pool, equipe.account_hash) as con:
            copia = await _ler_copia(con, equipe, r.entity_id)
        return plano.model_copy(update={"id": copia.plano.id}) if copia else plano

    async def listar(self) -> list[dict[str, str]]:
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            linhas = await _linhas_ativas(con, conta)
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
        pedido = Pedido("plano.criar", chave or str(uuid.uuid4()), {"nome": nome})
        # Com o id derivado da pessoa e da chave, o reenvio reconhece o plano também em outra conta dela.
        pessoa = self._acesso and self._acesso.usuario_id
        plano = plano_padrao(nome, str(uuid.uuid5(_IDS, f"{pessoa}|{pedido.chave}")) if pessoa else None)

        async def efeito(con: Conexao, conta: Conta, _: bool) -> Efeito | Recusa:
            existente = await ler_plano(con, conta, self._chaves, plano.id, travar=True)
            if not existente:
                return await gravar_plano(con, conta, self._chaves, plano, 201)
            if existente.plano.nome != nome:
                return _ID_EM_USO
            impressao = _impressao(conta, serializar(existente.plano))
            return Efeito(existente.entity_id, existente.versao, 201, impressao, impressao)

        return await self._gravar(pedido, efeito)

    async def salvar_secao(self, plano_id: str, secao: str, dados: object, chave: str | None = None) -> Plano:
        valor = SECOES[secao].validate_python(dados)
        if not id_valido(plano_id):
            raise PlanoNaoEncontrado
        conteudo = {"id": plano_id, "secao": secao, "dados": serializar(valor)}

        async def efeito(con: Conexao, conta: Conta, entrou_agora: bool) -> Efeito | Recusa:
            trazido = await ler_trazido(con, conta, self._chaves, plano_id) if entrou_agora else None
            # A trava vem antes da leitura: gravações do mesmo plano se enfileiram e nenhuma seção se perde.
            atual = trazido or await ler_plano(con, conta, self._chaves, plano_id, travar=True)
            if not atual:
                return _NAO_ENCONTRADO
            novo = {secao: valor, "atualizadoEm": proxima_atualizacao(atual.plano.atualizadoEm)}
            gravado = await gravar_plano(con, conta, self._chaves, atual.plano.model_copy(update=novo), 200)
            return replace(gravado, delta={"secao": secao})

        return await self._gravar(Pedido("plano.salvar_secao", chave or str(uuid.uuid4()), conteudo), efeito)

    async def recusar(self, acao: str, motivo: str, chave: str) -> None:
        """Registra na auditoria um pedido recusado antes de chegar à gravação."""
        await auditar_recusa(self._pool, await self._entrar(), acao, motivo, chave)
