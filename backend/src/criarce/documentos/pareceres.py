"""O parecer do mentor: o registro, na conta da equipe, e a leitura do que ele avalia."""

from dataclasses import replace
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, cast
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import BaseModel, StringConstraints, ValidationError

from criarce.banco import Conexao, Pool, assumir_conta, com_conta, voltar_ao_app
from criarce.documentos import TipoDocumento
from criarce.documentos.avisos import PARECER
from criarce.documentos.ciclo import Resultado, ler_ciclo
from criarce.documentos.guarda import abrir_linha
from criarce.documentos.textos import abrir_texto
from criarce.erros import CampoInvalido, SemVinculo
from criarce.idempotencia import Efeito, Evento, Gravado, Pedido, executar
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import abrir_lido, erro_da_gravacao
from criarce.planos.schema import serializar
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, abrir_conta, conferir_chave_mestra
from criarce.seguranca.envelope import abrir_json, selar_json
from criarce.vinculos import ha_vinculo


class Parecer(BaseModel):
    id: UUID
    resultado: Resultado
    orientacao: str
    prazo: date | None
    autoria: str
    data: datetime


class PedidoDeParecer(BaseModel):
    resultado: Resultado
    orientacao: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
    # Só dos ajustes.
    prazo: date | None = None
    envioId: UUID
    parecerVisto: UUID | None = None


_MENSAGENS = {
    "resultado": "Escolha o resultado.",
    "orientacao": "Escreva a orientação para a startup.",
    "prazo": "Informe o prazo dos ajustes.",
}
# Sem horário de verão, a diferença fixa dispensa a base de fusos do sistema.
_FORTALEZA = timezone(timedelta(hours=-3))


def hoje() -> date:
    return datetime.now(_FORTALEZA).date()


def ler_pedido(corpo: object) -> PedidoDeParecer:
    """Lança `CampoInvalido` com o primeiro campo a corrigir."""
    if isinstance(corpo, dict) and corpo.get("resultado") == "aceito":
        corpo = {**corpo, "prazo": None}
    try:
        pedido = PedidoDeParecer.model_validate(corpo)
    except ValidationError as erro:
        falha = erro.errors()[0]
        campo = str(falha["loc"][0]) if falha["loc"] else ""
        if campo not in _MENSAGENS:
            raise HTTPException(400, "Pedido inválido.") from None
        longa = falha["type"] == "string_too_long"
        raise CampoInvalido(campo, "Use até 5.000 caracteres na orientação." if longa else _MENSAGENS[campo]) from None
    if pedido.resultado == "ajustes" and not pedido.prazo:
        raise CampoInvalido("prazo", _MENSAGENS["prazo"])
    if pedido.prazo and pedido.prazo < hoje():
        raise CampoInvalido("prazo", "Escolha uma data a partir de hoje.")
    return pedido


def _contexto(conta: Conta, parecer_id: UUID) -> str:
    return f"parecer|{conta.account_hash}|{parecer_id}"


async def listar(con: Conexao, conta: Conta, tipo: str) -> list[Parecer]:
    """Do mais novo ao mais antigo, na conta já assumida, pela equipe ou pelo mentor."""
    linhas = await con.fetch(
        "select p.id, p.resultado, p.prazo, p.registrado_em as data, p.envelope from entities.pareceres p"
        " join entities.documento_envios e on e.account_hash = p.account_hash and e.id = p.envio_id"
        " where p.account_hash = $1 and e.tipo = $2 order by p.ordem desc",
        conta.account_hash,
        tipo,
    )
    return [
        Parecer.model_validate(
            {**linha, **cast(dict[str, str], abrir_json(linha["envelope"], conta.dek, _contexto(conta, linha["id"])))}
        )
        for linha in linhas
    ]


async def ler_enviado(con: Conexao, conta: Conta, tipo: TipoDocumento) -> dict[str, object] | None:
    """O conteúdo do último envio, com o papel do mentor: durante os ajustes, o banco não o devolve."""
    linha = await con.fetchrow(
        "select e.entity_id, e.natural_key_hash, e.versao, v.pii_envelope from entities.documento_envios e"
        " join entities.entity_versions v"
        " on v.account_hash = e.account_hash and v.entity_id = e.entity_id and v.version = e.versao"
        " where e.account_hash = $1 and e.tipo = $2 order by e.ordem desc limit 1",
        conta.account_hash,
        tipo,
    )
    if not linha:
        return None
    if tipo == "plano":
        lido = abrir_lido(conta, linha)
        return serializar(lido.plano) if lido else None
    texto = abrir_texto(tipo, linha["entity_id"], linha["versao"], abrir_linha(conta, linha))
    return {"secoes": texto.secoes, "atualizadoEm": texto.atualizado_em}


async def ler_da_equipe(pool: Pool, chaves: Chaves, acesso: Acesso | None, tipo: str) -> list[Parecer]:
    await conferir_chave_mestra(pool, chaves)
    conta = await abrir_conta(pool, chaves, acesso)
    async with com_conta(pool, conta.account_hash) as con:
        return await listar(con, conta, tipo)


# Na ordem de `seguranca/conta.py`, em modo compartilhado: o fim da equipe, do acesso ou do vínculo espera a gravação do
# mentor, ou ela o espera e o encontra terminado. `exclusivo` também põe em fila as gravações do próprio mentor, como as
# da lista, que não têm uma linha de documento para travar. Devolve a autoria.
async def travar_vinculo(con: Conexao, mentor_id: UUID, equipe_id: UUID, *, exclusivo: bool = False) -> str:
    await con.execute("select from equipes where id = $1 for share", equipe_id)
    nome: str | None = await con.fetchval("select name from users where id = $1 for share", mentor_id)
    modo = "update" if exclusivo else "share"
    await con.execute(f"select from vinculos where equipe_id = $1 and encerrado_em is null for {modo}", equipe_id)
    if not await ha_vinculo(con, mentor_id, equipe_id):
        raise SemVinculo
    return (nome or "").strip() or "Mentoria"


async def _registrar(
    con: Conexao, conta: Conta, mentor_id: UUID, tipo: str, pedido: PedidoDeParecer, avisar: bool
) -> Efeito:
    await voltar_ao_app(con)
    assert conta.equipe_id
    autoria = await travar_vinculo(con, mentor_id, conta.equipe_id)
    await assumir_conta(con, "app_agent_rw", conta.account_hash)
    # O envio não muda enquanto o vínculo está travado; outro parecer pode chegar antes desta linha.
    impressao: str | None = await con.fetchval(
        "select canonical_fingerprint from entities.entity_registry where account_hash = $1 and entity_id = ("
        "select entity_id from entities.documento_envios where account_hash = $1 and tipo = $2"
        " order by ordem desc limit 1) for update",
        conta.account_hash,
        tipo,
    )
    ciclo = await ler_ciclo(con, conta.account_hash, tipo)
    ciclo.conferir_parecer(pedido.resultado, pedido.envioId, pedido.parecerVisto)
    assert ciclo.envio and impressao
    id_ = uuid4()
    await con.execute(
        "insert into entities.pareceres (id, account_hash, envio_id, resultado, prazo, mentor_id, envelope)"
        " values ($1, $2, $3, $4, $5, $6, $7)",
        id_,
        conta.account_hash,
        ciclo.envio.id,
        pedido.resultado,
        pedido.prazo,
        mentor_id,
        selar_json({"orientacao": pedido.orientacao, "autoria": autoria}, conta.dek, _contexto(conta, id_)),
    )
    # O conteúdo não muda com o parecer: a impressão de antes e a de depois são a mesma.
    delta = {"parecer": str(id_)}
    evento = Evento(PARECER, delta) if avisar else None
    return Efeito(ciclo.envio.entity_id, ciclo.envio.versao, 201, impressao, impressao, delta, evento)


async def registrar(
    pool: Pool, conta: Conta, mentor_id: UUID, tipo: str, pedido: PedidoDeParecer, chave: str, avisar: bool
) -> None:
    """`conta` é a da equipe, aberta pelo mentor. Repetir com a mesma chave não muda nada."""
    # A participação conferida em cada gravação é a de quem está na equipe, e o mentor não está.
    da_equipe = replace(conta, usuario_id=None)
    conteudo = {"tipo": tipo, **pedido.model_dump(mode="json")}
    r = await executar(
        pool,
        da_equipe,
        Pedido("parecer.registrar", chave, conteudo),
        lambda con: _registrar(con, da_equipe, mentor_id, tipo, pedido, avisar),
    )
    if not isinstance(r, Gravado):
        raise erro_da_gravacao(r)
