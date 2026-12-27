"""O avanço de uma startup: fases concluídas, próximo passo e selos.

A fase de um documento é concluída pelo último parecer dele, e nada é gravado. As demais são registradas pela equipe do
CriarCE: `concluir` e `desfazer` rodam na transação de quem chama, na ordem de travas de `travar_pessoas`.
"""

from collections import defaultdict
from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from criarce.banco import Conexao, Pool, assumir_conta, conexao
from criarce.documentos import DA_STARTUP, NOMES, TipoDocumento
from criarce.documentos.ciclo import Situacao, ler_ciclo
from criarce.documentos.guarda import tem_ativo
from criarce.erros import Conflito, NaoEncontrado
from criarce.jornada.fases import FASES
from criarce.login.sessoes import Acesso
from criarce.planos.schema import iso
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta, conferir_chave_mestra

# O Levantamento Técnico não conclui nenhuma.
_FASE_DO_DOCUMENTO = {fase.documento: fase.numero for fase in FASES if fase.documento}


class Selo(BaseModel):
    nome: str
    texto: str


class FaseDoMapa(BaseModel):
    numero: int
    concluidaEm: str | None
    selo: Selo | None


class Proximo(BaseModel):
    tipo: Literal["parecer", "continuar", "comecar", "criarce"]
    # Nula no Levantamento Técnico.
    fase: int | None
    # Nulo quando o passo é do CriarCE.
    documento: TipoDocumento | None = None
    # Só dos ajustes.
    prazo: date | None = None


class Avanco(BaseModel):
    fases: list[FaseDoMapa]
    proximo: Proximo | None


class FaseRegistrada(BaseModel):
    numero: int
    concluidaEm: str | None
    por: str | None


@dataclass(frozen=True)
class Conclusao:
    em: datetime
    por: str


@dataclass(frozen=True)
class DocumentoNoAvanco:
    tipo: TipoDocumento
    situacao: Situacao
    prazo: date | None


_PASSOS: tuple[tuple[Situacao, Literal["parecer", "continuar", "comecar"]], ...] = (
    ("ajustes", "parecer"),
    ("em-preenchimento", "continuar"),
    ("nao-iniciado", "comecar"),
)


def proximo_passo(documentos: Sequence[DocumentoNoAvanco], concluidas: Collection[int]) -> Proximo | None:
    """Primeiro o que depende da startup. Sem isso, a primeira fase aberta que o CriarCE registra."""
    # O prazo mais próximo e, no empate, a ordem recebida. Só os ajustes têm prazo.
    por_prazo = sorted(documentos, key=lambda documento: documento.prazo or date.max)
    for situacao, passo in _PASSOS:
        if d := next((documento for documento in por_prazo if documento.situacao == situacao), None):
            return Proximo(tipo=passo, fase=_FASE_DO_DOCUMENTO.get(d.tipo), documento=d.tipo, prazo=d.prazo)
    aberta = next((f.numero for f in FASES if not f.documento and f.numero not in concluidas), None)
    return Proximo(tipo="criarce", fase=aberta) if aberta else None


async def ler_conclusoes(con: Conexao, equipes: Collection[UUID]) -> dict[UUID, dict[int, Conclusao]]:
    """As registradas e não desfeitas, por equipe e fase. Com o papel do app."""
    linhas = await con.fetch(
        "select c.equipe_id, c.fase, c.concluida_em, coalesce(u.name, u.email) as por"
        " from fase_conclusoes c join users u on u.id = c.concluida_por"
        " where c.equipe_id = any($1) and c.desfeita_em is null",
        equipes,
    )
    conclusoes: dict[UUID, dict[int, Conclusao]] = defaultdict(dict)
    for linha in linhas:
        conclusoes[linha["equipe_id"]][linha["fase"]] = Conclusao(linha["concluida_em"], linha["por"])
    return conclusoes


def fases_registradas(conclusoes: dict[int, Conclusao]) -> list[FaseRegistrada]:
    """As que o CriarCE conclui, também as abertas."""
    lidas = [(fase.numero, conclusoes.get(fase.numero)) for fase in FASES if not fase.documento]
    return [
        FaseRegistrada(numero=numero, concluidaEm=iso(c.em) if c else None, por=c.por if c else None)
        for numero, c in lidas
    ]


async def ler_avanco(pool: Pool, chaves: Chaves, acesso: Acesso | None) -> Avanco:
    """Sem equipe, o da própria conta, que não tem conclusões."""
    await conferir_chave_mestra(pool, chaves)
    conta = await abrir_conta(pool, chaves, acesso)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        registradas = (await ler_conclusoes(con, [conta.equipe_id])).get(conta.equipe_id) if conta.equipe_id else None
        iniciados = {tipo: await tem_ativo(con, conta.account_hash, tipo) for tipo in DA_STARTUP}
        await assumir_conta(con, "app_agent_rw", conta.account_hash)
        ciclos = {tipo: await ler_ciclo(con, conta.account_hash, tipo) for tipo in DA_STARTUP}
    datas = {numero: conclusao.em for numero, conclusao in (registradas or {}).items()}
    for tipo, ciclo in ciclos.items():
        if tipo in _FASE_DO_DOCUMENTO and ciclo.parecer and ciclo.parecer.resultado == "aceito":
            datas[_FASE_DO_DOCUMENTO[tipo]] = ciclo.parecer.registrado_em
    fases = [
        FaseDoMapa(
            numero=fase.numero,
            concluidaEm=iso(datas[fase.numero]) if fase.numero in datas else None,
            selo=Selo(nome=fase.selo, texto=fase.conquista) if fase.numero in datas else None,
        )
        for fase in FASES
    ]
    documentos = [
        DocumentoNoAvanco(tipo, ciclo.situacao(iniciados[tipo]), ciclo.parecer.prazo if ciclo.parecer else None)
        for tipo, ciclo in ciclos.items()
    ]
    return Avanco(fases=fases, proximo=proximo_passo(documentos, datas))


async def _travar(con: Conexao, equipe_id: UUID, numero: int) -> None:
    fase = next((fase for fase in FASES if fase.numero == numero), None)
    if not fase:
        raise NaoEncontrado("Fase não encontrada.")
    if fase.documento:
        raise Conflito("fase_por_documento", f"O aceite do {NOMES[fase.documento]} conclui esta fase.")
    equipe = await con.fetchrow("select encerrada_em from equipes where id = $1 for update", equipe_id)
    if not equipe:
        raise NaoEncontrado("Startup não encontrada.")
    if equipe["encerrada_em"]:
        raise Conflito("equipe_encerrada", "Esta equipe foi desfeita.")


async def concluir(con: Conexao, equipe_id: UUID, fase: int, autor: UUID) -> bool:
    """Se foi este pedido que a concluiu: a repetição não muda nada."""
    await _travar(con, equipe_id, fase)
    return bool(
        await con.fetchval(
            "insert into fase_conclusoes (equipe_id, fase, concluida_por) values ($1, $2, $3)"
            " on conflict (equipe_id, fase) where desfeita_em is null do nothing returning true",
            equipe_id,
            fase,
            autor,
        )
    )


async def desfazer(con: Conexao, equipe_id: UUID, fase: int, autor: UUID) -> bool:
    """Se foi este pedido que a desfez. O registro anterior permanece."""
    await _travar(con, equipe_id, fase)
    return bool(
        await con.fetchval(
            "update fase_conclusoes set desfeita_em = clock_timestamp(), desfeita_por = $3"
            " where equipe_id = $1 and fase = $2 and desfeita_em is null returning true",
            equipe_id,
            fase,
            autor,
        )
    )
