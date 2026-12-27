"""Planos cifrados por conta, com versões e gravação idempotente."""

import uuid
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, replace
from typing import Any

import asyncpg

from criarce.banco import Conexao, Pool, assumir_conta, com_conta
from criarce.documentos.ciclo import exigir_editavel, ler_ciclo
from criarce.documentos.guarda import (
    Documento,
    abrir_linha,
    conferir,
    da_equipe_deixada,
    gravar,
    impressao,
    inserir_copia,
    ler_original,
    ler_versao,
    linhas_ativas,
    localizar,
)
from criarce.erros import (
    Conflito,
    IdempotenciaError,
    PlanoNaoEncontrado,
    em_andamento,
    fora_da_equipe,
    outro_documento,
)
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
    Sumario,
    id_valido,
    plano_padrao,
    proxima_atualizacao,
    resumo_do_plano,
    serializar,
)
from criarce.seguranca.chaves import Chaves, account_hash, natural_key_hash
from criarce.seguranca.conta import (
    Conta,
    abrir_conta,
    abrir_conta_pessoal,
    conferir_chave_mestra,
    na_conta_atual,
)

_TIPO = "plano"
_SALVAR_SECAO = "plano.salvar_secao"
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
class Base:
    """A versão em que o texto de uma seção se baseou, e as chaves das gravações dela ainda sem resposta."""

    entity_id: uuid.UUID
    versao: int
    pendentes: tuple[str, ...] = ()


async def _localizar(
    con: Conexao, conta: str, chaves: Chaves, plano_id: str, *, travar: bool, status: Sequence[str] = ("active",)
) -> asyncpg.Record | None:
    return await localizar(con, conta, _TIPO, natural_key_hash(chaves, _TIPO, plano_id), travar=travar, status=status)


def abrir_lido(conta: Conta, linha: asyncpg.Record | None) -> PlanoLido | None:
    """Pede `entity_id`, `natural_key_hash`, `versao` e `pii_envelope`, do registro ou do histórico."""
    if not linha:
        return None
    return PlanoLido(linha["entity_id"], linha["versao"], Plano.model_validate(abrir_linha(conta, linha)))


async def ler_plano(
    con: Conexao, conta: Conta, chaves: Chaves, plano_id: str, *, travar: bool = False
) -> PlanoLido | None:
    return abrir_lido(conta, await _localizar(con, conta.account_hash, chaves, plano_id, travar=travar))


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
    return abrir_lido(conta, linha)


async def ler_trazido(con: Conexao, conta: Conta, chaves: Chaves, plano_id: str) -> PlanoLido | None:
    """O plano que tinha este id na conta pessoal, como está na equipe. Lá, o id pode ser outro, ou de outro plano."""
    if not conta.equipe_id:
        return None
    pessoal = account_hash(chaves, str(conta.usuario_id))
    await assumir_conta(con, "app_agent_rw", pessoal)
    original = await _localizar(con, pessoal, chaves, plano_id, travar=False, status=("archived",))
    await assumir_conta(con, "app_agent_rw", conta.account_hash)
    return await _ler_copia(con, conta, original["entity_id"]) if original else None


async def ler_id(con: Conexao, conta: Conta, entity_id: uuid.UUID) -> str | None:
    """O id que a tela usa, enquanto o plano está ativo."""
    linha = await con.fetchrow(
        "select natural_key_hash, current_version as versao, pii_envelope from entities.entity_registry"
        " where account_hash = $1 and entity_id = $2 and status = 'active'",
        conta.account_hash,
        entity_id,
    )
    return abrir_linha(conta, linha)["id"] if linha else None


async def ler_sumario(con: Conexao, conta: Conta) -> Sumario | None:
    """O do plano da jornada ou, antes do primeiro envio, o do alterado por último. Na conta já assumida."""
    linhas = await linhas_ativas(con, conta, _TIPO)
    envio = (await ler_ciclo(con, conta.account_hash, _TIPO)).envio
    da_jornada = [linha for linha in linhas if envio and linha["entity_id"] == envio.entity_id]
    planos = [abrir_linha(conta, linha) for linha in da_jornada or linhas]
    if not planos:
        return None
    return Plano.model_validate(max(planos, key=lambda plano: plano["atualizadoEm"])).sumario


async def gravar_plano(
    con: Conexao, conta: Conta, chaves: Chaves, plano: Plano, status: int, motivo_remocao: str | None = None
) -> Efeito:
    """Cria ou versiona. `plano.id` deve ser o id canônico, como `ler_plano` o devolve.

    Com `motivo_remocao`, a nova versão é o tombstone: o conteúdo fica guardado, e o plano deixa de ser lido.
    Lança `Conflito` se o plano está em avaliação ou aceito.
    """
    natural = natural_key_hash(chaves, _TIPO, plano.id)
    return await gravar(con, conta, _TIPO, natural, serializar(plano), status, motivo_remocao)


# As funções abaixo passam planos entre contas, na transação e com as travas de quem chama. Cada uma pede a conta em
# que lê ou grava já assumida.


async def receber_copia(
    con: Conexao, conta: Conta, chaves: Chaves, documento: Documento, *, id_novo: bool = False
) -> uuid.UUID:
    """Copia o documento para esta conta, com a mesma versão. O id do plano também muda se já houver um ativo com ele."""
    plano_id = documento.conteudo["id"]
    if id_novo or await _localizar(con, conta.account_hash, chaves, plano_id, travar=False):
        plano_id = str(uuid.uuid4())
    copia = Documento(_TIPO, uuid.uuid4(), documento.versao, {**documento.conteudo, "id": plano_id})
    await inserir_copia(con, conta, natural_key_hash(chaves, _TIPO, plano_id), copia)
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
    plano = Plano.model_validate({**copia.conteudo, "id": abrir_linha(conta, linha)["id"]})
    gravado = await gravar_plano(con, conta, chaves, plano, 200)
    await conferir(con, conta, Documento(_TIPO, original_id, gravado.versao, serializar(plano)))


async def _ler_versao(con: Conexao, conta: Conta, entity_id: uuid.UUID, versao: int) -> Plano | None:
    conteudo = await ler_versao(con, conta, entity_id, versao)
    return Plano.model_validate(conteudo) if conteudo else None


# As conferências de uma gravação de seção rodam na transação dela, com a participação e a linha do plano travadas.


async def _conferir_saida(
    con: Conexao, conta: Conta, chaves: Chaves, atual: PlanoLido | None, base: Base | None, chave: str
) -> None:
    """Lança `fora_da_equipe` se o texto pode ser o de uma equipe que a pessoa deixou."""
    if not await con.fetchval(
        "select exists (select from equipe_pessoas where usuario_id = $1 and saida_em is not null)", conta.usuario_id
    ):
        return
    if not base or (not conta.equipe_id and not (atual and base.entity_id == atual.entity_id)):
        raise fora_da_equipe()
    if await da_equipe_deixada(con, conta, chaves, base.entity_id, _SALVAR_SECAO, [chave, *base.pendentes]):
        raise fora_da_equipe()


# A maior versão que as chaves gravaram nesta seção deste documento. As demais chaves não contam.
async def _versao_pendente(con: Conexao, conta: Conta, entity_id: uuid.UUID, secao: str, base: Base) -> int:
    versao: int | None = await con.fetchval(
        "select max((k.response_body->>'versao')::int) from idempotency.keys k"
        " join ledger.transactions t on t.account_hash = k.account_hash and t.tx_id = k.tx_id"
        " where k.account_hash = $1 and k.operation = $2 and k.idempotency_key = any($3) and k.state = 'succeeded'"
        " and t.entity_id = $4 and t.payload_delta->>'secao' = $5",
        conta.account_hash,
        _SALVAR_SECAO,
        base.pendentes,
        entity_id,
        secao,
    )
    return versao or 0


def _dados(plano: Plano, secao: str) -> dict[str, Any]:
    return serializar(getattr(plano, secao))


async def _segue_da_base(
    con: Conexao, conta: Conta, pessoal: Conta | None, atual: PlanoLido, secao: str, recebido: object, base: Base
) -> bool:
    """Se a seção já tem o texto recebido, ou está como na maior versão entre a base e as pendentes que gravaram.

    Lança `outro_documento` se a base não é deste plano.
    """
    documentos = [(conta, atual.entity_id)]
    # Até a versão copiada, o histórico do que a pessoa trouxe nesta participação está na conta pessoal dela, com a
    # mesma contagem.
    if pessoal and (original := await ler_original(con, conta, atual.entity_id)):
        documentos.append((pessoal, original))
    # Antes de comparar o texto: a resposta traz a versão deste documento, e a aba de outro passaria a gravar aqui.
    if base.entity_id not in [entity_id for _, entity_id in documentos]:
        raise outro_documento()
    if _dados(atual.plano, secao) == recebido:
        return True

    maior, referencia = 0, None
    for dona, entity_id in documentos:
        await assumir_conta(con, "app_agent_rw", dona.account_hash)
        da_base = base.versao if entity_id == base.entity_id else 0
        versao = max(da_base, await _versao_pendente(con, dona, entity_id, secao, base))
        if versao > maior:
            maior, referencia = versao, await _ler_versao(con, dona, entity_id, versao)
    await assumir_conta(con, "app_agent_rw", conta.account_hash)
    return referencia is not None and _dados(referencia, secao) == _dados(atual.plano, secao)


def erro_da_gravacao(r: Recusa | Pendente | EmAndamento | Divergente) -> Exception:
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

    # O efeito recebe também a conta pessoal de quem está em uma equipe, e se a pessoa entrou nela durante o pedido,
    # que começou na conta pessoal.
    async def _gravar(
        self, pedido: Pedido, efeito: Callable[[Conexao, Conta, Conta | None, bool], Awaitable[Efeito | Recusa]]
    ) -> PlanoLido:
        tentativas = 0

        async def na_conta(conta: Conta) -> PlanoLido:
            nonlocal tentativas
            tentativas += 1
            pessoal = None
            # Reenvio de quem entrou na equipe com a resposta perdida: a passagem já levou o que a chave gravou
            # na conta pessoal, e executar de novo daria outro plano ou desfaria a edição de um colega.
            if conta.equipe_id:
                pessoal = await abrir_conta_pessoal(self._pool, self._chaves, self._acesso)
                if feito := await ja_gravado(self._pool, pessoal, pedido):
                    return await self._resposta_na_equipe(conta, pessoal, feito)
            # Uma segunda tentativa só acontece porque a pessoa entrou em uma equipe durante a primeira.
            r = await executar(self._pool, conta, pedido, lambda con: efeito(con, conta, pessoal, tentativas > 1))
            if not isinstance(r, Gravado):
                raise erro_da_gravacao(r)
            return await self._resposta(conta, r)

        return await na_conta_atual(self._entrar, na_conta)

    # A versão é a do texto devolvido, e não a atual: como base da próxima gravação, ela revela o que mudou depois.
    async def _resposta(self, conta: Conta, r: Gravado) -> PlanoLido:
        assert r.entity_id
        async with com_conta(self._pool, conta.account_hash) as con:
            plano = await _ler_versao(con, conta, r.entity_id, r.versao)
        assert plano
        return PlanoLido(r.entity_id, r.versao, plano)

    # O que a chave gravou, com o id que o plano tem na equipe. A versão é a do original, que vale como base da cópia.
    async def _resposta_na_equipe(self, equipe: Conta, pessoal: Conta, r: Gravado) -> PlanoLido:
        lido = await self._resposta(pessoal, r)
        async with com_conta(self._pool, equipe.account_hash) as con:
            copia = await _ler_copia(con, equipe, lido.entity_id)
        return replace(lido, plano=lido.plano.model_copy(update={"id": copia.plano.id})) if copia else lido

    async def listar(self) -> list[dict[str, str]]:
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            linhas = await linhas_ativas(con, conta, _TIPO)
        # Sem o schema: o resumo só usa campos que todo plano gravado tem, e validar cada plano inteiro custaria mais.
        resumos = [resumo_do_plano(abrir_linha(conta, linha)) for linha in linhas]
        return sorted(resumos, key=lambda resumo: resumo["atualizadoEm"], reverse=True)

    async def sumario(self) -> Sumario | None:
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            return await ler_sumario(con, conta)

    async def obter(self, plano_id: str) -> PlanoLido | None:
        if not id_valido(plano_id):
            return None
        conta = await self._entrar()
        async with com_conta(self._pool, conta.account_hash) as con:
            return await ler_plano(con, conta, self._chaves, plano_id)

    async def criar(self, nome: str, chave: str | None = None) -> PlanoLido:
        pedido = Pedido("plano.criar", chave or str(uuid.uuid4()), {"nome": nome})
        # Com o id derivado da pessoa e da chave, o reenvio reconhece o plano também em outra conta dela.
        pessoa = self._acesso and self._acesso.usuario_id
        plano = plano_padrao(nome, str(uuid.uuid5(_IDS, f"{pessoa}|{pedido.chave}")) if pessoa else None)

        async def efeito(con: Conexao, conta: Conta, _: Conta | None, __: bool) -> Efeito | Recusa:
            existente = await ler_plano(con, conta, self._chaves, plano.id, travar=True)
            if not existente:
                return await gravar_plano(con, conta, self._chaves, plano, 201)
            if existente.plano.nome != nome:
                return _ID_EM_USO
            igual = impressao(conta, _TIPO, serializar(existente.plano))
            return Efeito(existente.entity_id, existente.versao, 201, igual, igual)

        return await self._gravar(pedido, efeito)

    async def salvar_secao(
        self, plano_id: str, secao: str, dados: object, chave: str | None = None, base: Base | None = None
    ) -> PlanoLido:
        valor = SECOES[secao].validate_python(dados)
        if not id_valido(plano_id):
            raise PlanoNaoEncontrado
        recebido = serializar(valor)
        # A base fica fora do conteúdo: a mesma chave com uma base mais nova continua o mesmo pedido.
        conteudo = {"id": plano_id, "secao": secao, "dados": recebido}
        pedido = Pedido(_SALVAR_SECAO, chave or str(uuid.uuid4()), conteudo)

        async def efeito(con: Conexao, conta: Conta, pessoal: Conta | None, entrou_agora: bool) -> Efeito | Recusa:
            trazido = await ler_trazido(con, conta, self._chaves, plano_id) if entrou_agora else None
            # A trava vem antes da leitura: gravações do mesmo plano se enfileiram e nenhuma seção se perde.
            atual = trazido or await ler_plano(con, conta, self._chaves, plano_id, travar=True)
            await _conferir_saida(con, conta, self._chaves, atual, base, pedido.chave)
            if not atual:
                return _NAO_ENCONTRADO
            # Antes de comparar a base: durante a pausa, a seção igual ou diferente recebe a mesma resposta.
            await exigir_editavel(con, conta.account_hash, atual.entity_id)
            if not base or not await _segue_da_base(con, conta, pessoal, atual, secao, recebido, base):
                raise Conflito(
                    "secao_alterada", "Esta seção mudou depois que você a abriu. O seu texto não foi gravado."
                )
            novo = {secao: valor, "atualizadoEm": proxima_atualizacao(atual.plano.atualizadoEm)}
            gravado = await gravar_plano(con, conta, self._chaves, atual.plano.model_copy(update=novo), 200)
            return replace(gravado, delta={"secao": secao})

        return await self._gravar(pedido, efeito)

    async def recusar(self, acao: str, motivo: str, chave: str) -> None:
        """Registra na auditoria um pedido recusado antes de chegar à gravação."""
        await auditar_recusa(self._pool, await self._entrar(), acao, motivo, chave)
