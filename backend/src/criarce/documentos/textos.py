"""O Documento de Requisitos e o Levantamento Técnico: um texto por seção, e no máximo um documento de cada por conta."""

from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from typing import Any, Literal
from uuid import UUID, uuid4

import asyncpg

from criarce.banco import Conexao, Pool, assumir_conta, com_conta, conexao
from criarce.documentos.ciclo import exigir_editavel
from criarce.documentos.guarda import (
    Documento,
    abrir_linha,
    conferir,
    criar,
    da_equipe_deixada,
    gravar,
    impressao,
    inserir_copia,
    ler_original,
    ler_versao,
    localizar,
    tem_ativo,
)
from criarce.erros import CampoInvalido, Conflito, fora_da_equipe, outro_documento
from criarce.idempotencia import Efeito, Gravado, Pedido, executar, ja_gravado
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import erro_da_gravacao
from criarce.planos.schema import agora_iso, proxima_atualizacao
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves, natural_key_hash
from criarce.seguranca.conta import (
    Conta,
    abrir_conta,
    abrir_conta_pessoal,
    conferir_chave_mestra,
    na_conta_atual,
)

type TipoDeTexto = Literal["requisitos", "levantamento"]
type Base = tuple[UUID, int]

# Na ordem da tela, como em `src/features/documentos/secoes.ts`.
SECOES: dict[TipoDeTexto, tuple[str, ...]] = {
    "requisitos": ("objetivos", "requisitos", "entregas", "escopoNegativo", "tarefas", "aprovacao"),
    "levantamento": ("contexto", "abordagens", "dados", "sugestoes", "pontosDeAtencao", "pesquisar"),
}
MAX_TEXTO = 10_000
_SALVAR = "documento.salvar_secao"
_UNICO = "unico"


@dataclass(frozen=True)
class TextoLido:
    entity_id: UUID
    versao: int
    # Todas as do tipo, vazias quando sem resposta.
    secoes: dict[str, str] = field(repr=False)
    atualizado_em: str


def conferir_texto(texto: object) -> str:
    if not isinstance(texto, str):
        raise CampoInvalido("texto", "Pedido inválido.")
    if len(texto) > MAX_TEXTO:
        raise CampoInvalido("texto", "Use até 10.000 caracteres nesta seção.")
    return texto


def faltas(secoes: Mapping[str, str], tipo: TipoDeTexto) -> list[str]:
    """As seções vazias ou só com espaços."""
    return [secao for secao in SECOES[tipo] if not secoes.get(secao, "").strip(ESPACOS_JS)]


# Uma chave fixa por tipo: o índice das chaves ativas garante um só documento por conta.
def chave_natural(chaves: Chaves, tipo: TipoDeTexto) -> str:
    return natural_key_hash(chaves, tipo, _UNICO)


def abrir_texto(tipo: TipoDeTexto, entity_id: UUID, versao: int, conteudo: dict[str, Any]) -> TextoLido:
    secoes = {secao: conteudo["secoes"].get(secao, "") for secao in SECOES[tipo]}
    return TextoLido(entity_id, versao, secoes, conteudo["atualizadoEm"])


async def ler_texto(
    con: Conexao, conta: Conta, chaves: Chaves, tipo: TipoDeTexto, *, travar: bool = False
) -> TextoLido | None:
    linha = await localizar(con, conta.account_hash, tipo, chave_natural(chaves, tipo), travar=travar)
    return abrir_texto(tipo, linha["entity_id"], linha["versao"], abrir_linha(conta, linha)) if linha else None


async def _da_versao(con: Conexao, conta: Conta, tipo: TipoDeTexto, entity_id: UUID, versao: int) -> TextoLido | None:
    conteudo = await ler_versao(con, conta, entity_id, versao)
    return abrir_texto(tipo, entity_id, versao, conteudo) if conteudo else None


async def tipos_ativos(pool: Pool, conta: str) -> list[TipoDeTexto]:
    """Os tipos que a conta tem, só pela existência: serve também a quem ainda não pode ler os documentos dela."""
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        return [tipo for tipo in SECOES if await tem_ativo(con, conta, tipo)]


async def passar_para(con: Conexao, conta: Conta, chaves: Chaves, documento: Documento) -> None:
    """Grava o conteúdo nesta conta, já assumida. Se ela tem um ativo deste tipo, entra como nova versão dele."""
    natural = natural_key_hash(chaves, documento.tipo, _UNICO)
    gravado = await gravar(con, conta, documento.tipo, natural, documento.conteudo, 200)
    assert gravado.entity_id
    await conferir(con, conta, replace(documento, entity_id=gravado.entity_id, versao=gravado.versao))


async def copiar_para(con: Conexao, conta: Conta, chaves: Chaves, documento: Documento) -> UUID | None:
    """Copia para esta conta, já assumida, com a mesma versão. `None` se ela já tem um deste tipo, que fica como está."""
    copia = replace(documento, entity_id=uuid4())
    try:
        # O índice decide também a disputa com um colega que o cria agora.
        async with con.transaction():
            await inserir_copia(con, conta, natural_key_hash(chaves, documento.tipo, _UNICO), copia)
    except asyncpg.UniqueViolationError:
        return None
    return copia.entity_id


async def _entrar(pool: Pool, chaves: Chaves, acesso: Acesso | None) -> Conta:
    await conferir_chave_mestra(pool, chaves)
    return await abrir_conta(pool, chaves, acesso)


async def ler(pool: Pool, chaves: Chaves, acesso: Acesso | None, tipo: TipoDeTexto) -> TextoLido | None:
    conta = await _entrar(pool, chaves, acesso)
    async with com_conta(pool, conta.account_hash) as con:
        return await ler_texto(con, conta, chaves, tipo)


async def _texto_da_base(
    con: Conexao,
    conta: Conta,
    pessoal: Conta | None,
    chaves: Chaves,
    tipo: TipoDeTexto,
    atual: TextoLido | None,
    base: Base,
    secao: str,
) -> str | None:
    """O texto que a pessoa leu, ou `None` se a versão não existe. Lança `Conflito` se a base é de outro documento."""
    entity_id, versao = base
    dona = conta if atual and atual.entity_id == entity_id else None
    # Até a versão copiada, o histórico do que a pessoa trouxe nesta participação está na conta dela, com a mesma
    # contagem.
    if not dona and pessoal and atual and await ler_original(con, conta, atual.entity_id) == entity_id:
        dona = pessoal
    if not dona:
        deixada = await da_equipe_deixada(con, conta, chaves, entity_id)
        raise fora_da_equipe() if deixada else outro_documento("documento")
    await assumir_conta(con, "app_agent_rw", dona.account_hash)
    lido = await _da_versao(con, dona, tipo, entity_id, versao)
    await assumir_conta(con, "app_agent_rw", conta.account_hash)
    return lido.secoes[secao] if lido else None


async def salvar_secao(
    pool: Pool,
    chaves: Chaves,
    acesso: Acesso | None,
    tipo: TipoDeTexto,
    secao: str,
    texto: str,
    base: Base | None,
    chave: str,
) -> TextoLido:
    """Vale se a seção está como a pessoa a leu, em `base`, ou já tem o texto recebido. Sem base, ela a leu vazia."""
    # A base fica fora do conteúdo: a mesma chave com uma base mais nova continua o mesmo pedido.
    pedido = Pedido(_SALVAR, chave, {"tipo": tipo, "secao": secao, "texto": texto})

    async def efeito(con: Conexao, conta: Conta, pessoal: Conta | None) -> Efeito:
        atual = await ler_texto(con, conta, chaves, tipo, travar=True)
        if atual:
            await exigir_editavel(con, conta.account_hash, atual.entity_id)
        lida = await _texto_da_base(con, conta, pessoal, chaves, tipo, atual, base, secao) if base else ""
        gravada = atual.secoes[secao] if atual else ""
        if atual and gravada == texto:
            igual = impressao(conta, tipo, {"secoes": atual.secoes})
            return Efeito(atual.entity_id, atual.versao, 200, igual, igual)
        if gravada != lida:
            raise Conflito("secao_alterada", "Esta seção mudou depois que você a abriu. O seu texto não foi gravado.")
        secoes = atual.secoes if atual else dict.fromkeys(SECOES[tipo], "")
        agora = proxima_atualizacao(atual.atualizado_em) if atual else agora_iso()
        conteudo = {"secoes": {**secoes, secao: texto}, "atualizadoEm": agora}
        # Sem documento na leitura, só cria: um colega pode tê-lo criado desde então, e o texto dele seria perdido.
        guardar = gravar if atual else criar
        gravado = await guardar(con, conta, tipo, chave_natural(chaves, tipo), conteudo, 200)
        return replace(gravado, delta={"secao": secao})

    # A resposta é a versão que o pedido gravou: como base da próxima gravação, ela revela o que mudou depois.
    async def resposta(conta: Conta, feito: Gravado) -> TextoLido:
        assert feito.entity_id
        async with com_conta(pool, conta.account_hash) as con:
            lido = await _da_versao(con, conta, tipo, feito.entity_id, feito.versao)
        assert lido
        return lido

    async def na_conta(conta: Conta) -> TextoLido:
        pessoal = await abrir_conta_pessoal(pool, chaves, acesso) if conta.equipe_id else None
        # Reenvio de quem entrou na equipe com a resposta perdida: executar de novo desfaria a edição de um colega.
        if pessoal and (feito := await ja_gravado(pool, pessoal, pedido)):
            return await resposta(pessoal, feito)
        try:
            r = await executar(pool, conta, pedido, lambda con: efeito(con, conta, pessoal))
        except asyncpg.UniqueViolationError:
            # Um colega criou o documento ao mesmo tempo. Agora a leitura o encontra.
            r = await executar(pool, conta, pedido, lambda con: efeito(con, conta, pessoal))
        if not isinstance(r, Gravado):
            raise erro_da_gravacao(r)
        return await resposta(conta, r)

    return await na_conta_atual(lambda: _entrar(pool, chaves, acesso), na_conta)
