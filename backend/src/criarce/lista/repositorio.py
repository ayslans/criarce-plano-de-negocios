"""As versões da Lista de Compras, na conta da equipe: o rascunho do mentor e o que ele enviou à startup.

Toda mudança inclui uma versão completa, e nenhuma é alterada. A atual é a de maior número.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field, replace
from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

import asyncpg
from pydantic import Field, StringConstraints

from criarce.banco import Conexao, Pool, assumir_conta, assumir_mentor, com_conta, conexao, voltar_ao_app
from criarce.documentos.avisos import LISTA
from criarce.documentos.pareceres import travar_vinculo
from criarce.erros import Conflito
from criarce.idempotencia import Efeito, Evento, Gravado, Pedido, executar
from criarce.lista.pedido import Informado, PedidoDePesquisa, ResultadoDaPesquisa
from criarce.planos.repositorio import erro_da_gravacao
from criarce.planos.schema import iso
from criarce.seguranca.canonico import hash_entidade
from criarce.seguranca.conta import Conta
from criarce.seguranca.envelope import abrir_json, selar_json

MAX_ITENS = 50

type Acao = Literal["itens", "pedido", "precos", "oferta", "envio"]
type IdDoItem = Annotated[str, StringConstraints(pattern="^[0-9a-f]{32}$")]


class ItemEnviado(Informado):
    """O que a tela do mentor grava. Oferta, preço, pedido e resultado são só do servidor, e o esquema os recusa."""

    id: IdDoItem
    # Links das ofertas a retirar.
    retiradas: Annotated[list[Annotated[str, Field(max_length=2048)]], Field(max_length=20)] = Field(default=[])


class ItemDaLista(Informado):
    id: IdDoItem
    pedido: PedidoDePesquisa | None = None
    # A versão em que ele foi gravado.
    pedidoVersao: int | None = None
    resultado: ResultadoDaPesquisa | None = None


@dataclass(frozen=True)
class Versao:
    numero: int
    acao: Acao
    autoria: str
    criada_em: datetime
    itens: list[ItemDaLista] = field(repr=False)


def na_tela(item: ItemDaLista) -> dict[str, Any]:
    """Sem os dois JSON da pesquisa: só as ofertas e a data delas."""
    resultado = item.resultado
    return {
        "id": item.id,
        **informado_de(item),
        "pesquisadoEm": iso(resultado.pesquisadoEm) if resultado else None,
        "ofertas": [oferta.model_dump() for oferta in resultado.ofertas] if resultado else [],
    }


def informado_de(item: Informado) -> dict[str, Any]:
    return item.model_dump(include=set(Informado.model_fields))


# O que o mentor escreveu na lista inteira, sem o que a pesquisa acrescenta.
def _do_mentor(itens: list[ItemDaLista]) -> list[tuple[str, dict[str, Any]]]:
    return [(item.id, informado_de(item)) for item in itens]


# O número entra para que uma versão não abra no lugar de outra.
def _contexto(conta: Conta, numero: int) -> str:
    return f"lista|{conta.account_hash}|{numero}"


def _abrir(conta: Conta, linha: asyncpg.Record) -> Versao:
    guardado: Any = abrir_json(linha["envelope"], conta.dek, _contexto(conta, linha["numero"]))
    itens = [ItemDaLista.model_validate(item) for item in guardado["itens"]]
    return Versao(linha["numero"], linha["acao"], guardado["autoria"], linha["criada_em"], itens)


async def ler_versoes(
    con: Conexao, conta: Conta, limite: int, *, antes: int | None = None, so_envios: bool = False
) -> list[Versao]:
    """Da mais nova à mais antiga, com o papel que quem chama assumiu: o da startup só alcança as enviadas."""
    linhas = await con.fetch(
        "select numero, acao, criada_em, envelope from entities.lista_versoes where account_hash = $1"
        " and ($2::int is null or numero < $2) and (not $3 or acao = 'envio') order by numero desc limit $4",
        conta.account_hash,
        antes,
        so_envios,
        limite,
    )
    return [_abrir(conta, linha) for linha in linhas]


async def ler_atual(con: Conexao, conta: Conta) -> Versao | None:
    return next(iter(await ler_versoes(con, conta, 1)), None)


async def ler_do_mentor(pool: Pool, conta: Conta, mentor_id: UUID) -> Versao | None:
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        await assumir_mentor(con, mentor_id, conta.account_hash)
        return await ler_atual(con, conta)


async def enviada_em(con: Conexao, account_hash: str) -> str | None:
    """A data do último envio, na conta já assumida pela startup ou pelo mentor. Não abre o conteúdo."""
    quando: datetime | None = await con.fetchval(
        "select criada_em from entities.lista_versoes where account_hash = $1 and acao = 'envio'"
        " order by numero desc limit 1",
        account_hash,
    )
    return iso(quando) if quando else None


async def ler_envios(pool: Pool, conta: Conta) -> list[Versao]:
    # shortcut: todos os envios em uma resposta; com centenas por startup, passar a páginas como as do histórico.
    async with com_conta(pool, conta.account_hash) as con:
        return await ler_versoes(con, conta, 1000, so_envios=True)


@dataclass(frozen=True)
class _Edicao:
    con: Conexao
    conta: Conta
    mentor_id: UUID
    autoria: str
    atual: Versao | None

    @property
    def proxima(self) -> int:
        return self.atual.numero + 1 if self.atual else 1

    async def incluir(self, acao: Acao, itens: list[ItemDaLista], status: int = 200, avisar: bool = False) -> Efeito:
        numero = self.proxima
        await assumir_conta(self.con, "app_agent_rw", self.conta.account_hash)
        guardado = {"autoria": self.autoria, "itens": [item.model_dump(mode="json") for item in itens]}
        await self.con.execute(
            "insert into entities.lista_versoes (account_hash, numero, equipe_id, autor_id, acao, envelope)"
            " values ($1, $2, $3, $4, $5, $6)",
            self.conta.account_hash,
            numero,
            self.conta.equipe_id,
            self.mentor_id,
            acao,
            selar_json(guardado, self.conta.dek, _contexto(self.conta, numero)),
        )
        evento = Evento(LISTA, {"lista": str(numero)}) if avisar else None
        antes = self._impressao(self.atual.itens) if self.atual else None
        # A lista não está em `entity_registry`: o livro guarda o número da versão.
        return Efeito(None, numero, status, antes, self._impressao(itens), {"versao": str(numero)}, evento)

    async def sem_mudanca(self) -> Efeito:
        await assumir_conta(self.con, "app_agent_rw", self.conta.account_hash)
        igual = self._impressao(self.atual.itens if self.atual else [])
        return Efeito(None, self.atual.numero if self.atual else 0, 200, igual, igual)

    def _impressao(self, itens: list[ItemDaLista]) -> str:
        return hash_entidade(self.conta.dek, "lista", [item.model_dump(mode="json") for item in itens])


async def _editar(
    pool: Pool, conta: Conta, mentor_id: UUID, pedido: Pedido, efeito: Callable[[_Edicao], Awaitable[Efeito]]
) -> Gravado:
    """`conta` é a da equipe, aberta pelo mentor. O efeito recebe a versão atual, com o vínculo travado."""
    # A participação conferida em cada gravação é a de quem está na equipe, e o mentor não está.
    da_equipe = replace(conta, usuario_id=None)

    async def na_transacao(con: Conexao) -> Efeito:
        await voltar_ao_app(con)
        assert da_equipe.equipe_id
        autoria = await travar_vinculo(con, mentor_id, da_equipe.equipe_id, exclusivo=True)
        await assumir_mentor(con, mentor_id, da_equipe.account_hash)
        return await efeito(_Edicao(con, da_equipe, mentor_id, autoria, await ler_atual(con, da_equipe)))

    r = await executar(pool, da_equipe, pedido, na_transacao)
    if not isinstance(r, Gravado):
        raise erro_da_gravacao(r)
    return r


def _lista_alterada() -> Conflito:
    return Conflito("lista_alterada", "Esta lista mudou em outra janela.")


def _mesclar(enviado: ItemEnviado, gravado: ItemDaLista | None) -> ItemDaLista:
    """Os campos do mentor sobre o que a pesquisa já achou. Mudar o produto retira a pesquisa; a quantidade, não."""
    campos = informado_de(enviado)
    if not gravado or {**informado_de(gravado), "quantidade": enviado.quantidade} != campos:
        return ItemDaLista(id=enviado.id, **campos)
    item = gravado.model_copy(update={"quantidade": enviado.quantidade})
    if not item.resultado or not enviado.retiradas:
        return item
    restantes = [oferta for oferta in item.resultado.ofertas if oferta.link not in enviado.retiradas]
    if len(restantes) == len(item.resultado.ofertas):
        return item
    # Sem nenhuma, não é "nada encontrado": o item volta a esperar uma pesquisa.
    resultado = item.resultado.model_copy(update={"ofertas": restantes}) if restantes else None
    return item.model_copy(update={"resultado": resultado})


async def gravar_itens(
    pool: Pool, conta: Conta, mentor_id: UUID, lida: int | None, itens: list[ItemEnviado], chave: str
) -> None:
    """`lida` é a versão que a tela leu. Só o que o mentor escreveu conta como mudança em outra janela."""

    async def efeito(edicao: _Edicao) -> Efeito:
        atual = edicao.atual
        atuais = atual.itens if atual else []
        if lida != (atual.numero if atual else None):
            base = await ler_versoes(edicao.con, edicao.conta, 1, antes=lida + 1) if lida else []
            da_base = base[0].itens if base and base[0].numero == lida else []
            if _do_mentor(da_base) != _do_mentor(atuais):
                raise _lista_alterada()
        gravados = {item.id: item for item in atuais}
        novos = [_mesclar(item, gravados.get(item.id)) for item in itens]
        if novos == atuais:
            return await edicao.sem_mudanca()
        return await edicao.incluir("oferta" if _do_mentor(novos) == _do_mentor(atuais) else "itens", novos)

    conteudo = {"versao": lida, "itens": [item.model_dump() for item in itens]}
    await _editar(pool, conta, mentor_id, Pedido("lista.gravar", chave, conteudo), efeito)


def _com_pesquisa(
    itens: list[ItemDaLista], pedido: PedidoDePesquisa, versao: int, resultado: ResultadoDaPesquisa | None
) -> list[ItemDaLista]:
    """Só o item pesquisado muda, e só se o produto ainda é o do pedido. A quantidade não conta."""
    item = next((item for item in itens if item.id == pedido.itemId), None)
    if not item or {**informado_de(item), "quantidade": pedido.informado.quantidade} != pedido.informado.model_dump():
        raise Conflito("item_alterado", "O item mudou durante a pesquisa. Pesquise de novo.")
    mudanca = {"pedido": pedido, "pedidoVersao": versao, "resultado": resultado}
    return [outro.model_copy(update=mudanca) if outro.id == item.id else outro for outro in itens]


async def gravar_pedido(pool: Pool, conta: Conta, mentor_id: UUID, pedido: PedidoDePesquisa, chave: str) -> int:
    """A versão em que o pedido ficou. As ofertas que o item já tinha continuam até o resultado novo."""

    async def efeito(edicao: _Edicao) -> Efeito:
        atuais = edicao.atual.itens if edicao.atual else []
        anterior = next((item.resultado for item in atuais if item.id == pedido.itemId), None)
        return await edicao.incluir("pedido", _com_pesquisa(atuais, pedido, edicao.proxima, anterior))

    # O final distingue a chave das duas gravações sem passar do tamanho aceito.
    conteudo = pedido.model_dump(mode="json")
    r = await _editar(pool, conta, mentor_id, Pedido("lista.pedido", f"{chave[-121:]}:pedido", conteudo), efeito)
    return r.versao


async def gravar_resultado(
    pool: Pool,
    conta: Conta,
    mentor_id: UUID,
    pedido: PedidoDePesquisa,
    resultado: ResultadoDaPesquisa,
    pedido_http: Pedido,
) -> None:
    async def efeito(edicao: _Edicao) -> Efeito:
        atuais = edicao.atual.itens if edicao.atual else []
        return await edicao.incluir("precos", _com_pesquisa(atuais, pedido, resultado.pedidoVersao, resultado))

    await _editar(pool, conta, mentor_id, pedido_http, efeito)


async def enviar_lista(pool: Pool, conta: Conta, mentor_id: UUID, lida: int, chave: str, avisar: bool) -> None:
    async def efeito(edicao: _Edicao) -> Efeito:
        atual = edicao.atual
        if not atual or not atual.itens:
            raise Conflito("lista_vazia", "Inclua ao menos um item antes de enviar.")
        if atual.numero != lida:
            raise _lista_alterada()
        ultimo = await ler_versoes(edicao.con, edicao.conta, 1, so_envios=True)
        # Pelo que a startup vê: um pedido de pesquisa sem resultado não muda nada para ela.
        if ultimo and list(map(na_tela, ultimo[0].itens)) == list(map(na_tela, atual.itens)):
            raise Conflito("lista_ja_enviada", "Esta lista já foi enviada.")
        return await edicao.incluir("envio", atual.itens, 201, avisar)

    await _editar(pool, conta, mentor_id, Pedido("lista.enviar", chave, {"versao": lida}), efeito)
