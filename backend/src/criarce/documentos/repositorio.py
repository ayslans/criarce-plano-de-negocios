"""Envio e situação dos documentos da startup, na conta da equipe."""

from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from criarce.banco import Conexao, Pool, assumir_conta, conexao, voltar_ao_app
from criarce.documentos import NOMES, TipoDocumento
from criarce.documentos.ciclo import Situacao, ler_ciclo
from criarce.documentos.guarda import tem_ativo
from criarce.documentos.textos import faltas, ler_texto, tipos_ativos
from criarce.equipes.nome import abrir_perfil
from criarce.erros import Conflito, NaoEncontrado, SoRepresentante
from criarce.idempotencia import Efeito, Gravado, Pedido, executar
from criarce.login.sessoes import Acesso
from criarce.planos.completude import pendencias
from criarce.planos.repositorio import RepositorioPlanos, erro_da_gravacao, ler_id, ler_plano
from criarce.planos.schema import id_valido, iso
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, abrir_conta, conferir_chave_mestra, na_conta_atual

type Impedimento = Literal["sem_equipe", "equipe_incompleta", "sem_mentor", "nao_representante"]


class Documento(BaseModel):
    tipo: str
    situacao: Situacao
    # Só depois do primeiro envio: antes dele, a representante ainda não escolheu o plano da jornada.
    planoId: str | None
    enviadoEm: str | None
    prazo: str | None
    mentor: str | None
    representante: str | None
    impedimento: Impedimento | None


@dataclass(frozen=True)
class _Equipe:
    pessoas: int
    representa: bool
    representante: str
    mentor: str | None

    @property
    def impedimento(self) -> Impedimento | None:
        if self.pessoas < 2:
            return "equipe_incompleta"
        if not self.mentor:
            return "sem_mentor"
        return None if self.representa else "nao_representante"


_RECUSAS: dict[Impedimento, str] = {
    "sem_equipe": "O envio é feito em equipe. Crie a sua e convide uma pessoa.",
    "equipe_incompleta": "A equipe precisa de duas pessoas para enviar. Convide um colega.",
    "sem_mentor": "A equipe do CriarCE ainda vai indicar quem acompanha a sua startup.",
}
_VINCULO = "from vinculos v join users u on u.id = v.mentor_id where v.equipe_id = $1 and v.encerrado_em is null"


# Com o papel do app. `None` sem equipe.
async def _ler_equipe(con: Conexao, conta: Conta) -> _Equipe | None:
    if not conta.equipe_id:
        return None
    pessoas = await con.fetch(
        "select p.usuario_id, p.papel, p.perfil_envelope, coalesce(u.name, u.email) as nome"
        " from equipe_pessoas p join users u on u.id = p.usuario_id where p.equipe_id = $1 and p.saida_em is null",
        conta.equipe_id,
    )
    # A equipe foi desfeita depois de a conta ser aberta.
    if not pessoas:
        return None
    representante = next(pessoa for pessoa in pessoas if pessoa["papel"] == "representante")
    id_, envelope = representante["usuario_id"], representante["perfil_envelope"]
    return _Equipe(
        pessoas=len(pessoas),
        representa=id_ == conta.usuario_id,
        representante=abrir_perfil(conta, id_, envelope)["nome"] if envelope else representante["nome"],
        mentor=await con.fetchval(f"select coalesce(u.name, u.email) {_VINCULO}", conta.equipe_id),
    )


async def _entrar(pool: Pool, chaves: Chaves, acesso: Acesso | None) -> Conta:
    await conferir_chave_mestra(pool, chaves)
    return await abrir_conta(pool, chaves, acesso)


async def ler_documento(pool: Pool, chaves: Chaves, acesso: Acesso | None, tipo: str) -> Documento:
    conta = await _entrar(pool, chaves, acesso)
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        equipe = await _ler_equipe(con, conta)
        iniciado = await tem_ativo(con, conta.account_hash, tipo)
        await assumir_conta(con, "app_agent_rw", conta.account_hash)
        ciclo = await ler_ciclo(con, conta.account_hash, tipo)
        plano_id = await ler_id(con, conta, ciclo.envio.entity_id) if ciclo.envio and tipo == "plano" else None
    prazo = ciclo.parecer.prazo if ciclo.parecer else None
    return Documento(
        tipo=tipo,
        situacao=ciclo.situacao(iniciado),
        planoId=plano_id,
        enviadoEm=iso(ciclo.envio.enviado_em) if ciclo.envio else None,
        prazo=prazo.isoformat() if prazo else None,
        mentor=equipe.mentor if equipe else None,
        representante=equipe.representante if equipe else None,
        impedimento=equipe.impedimento if equipe else "sem_equipe",
    )


async def listar_documentos(pool: Pool, chaves: Chaves, acesso: Acesso) -> list[dict[str, str]]:
    """Os que a pessoa levaria a uma equipe ou, para quem já participa, os dela. Dos únicos por conta, só o tipo."""
    planos = await RepositorioPlanos(pool, chaves, acesso).listar()
    conta = await _entrar(pool, chaves, acesso)
    unicos = await tipos_ativos(pool, conta.account_hash)
    return [
        *({"id": plano["id"], "nome": plano["nome"], "tipo": "plano"} for plano in planos),
        *({"id": tipo, "nome": NOMES[tipo], "tipo": tipo} for tipo in unicos),
    ]


# O vínculo é um por equipe: travado antes, põe em fila dois envios de planos diferentes.
async def _conferir_quem_envia(con: Conexao, conta: Conta) -> None:
    if conta.equipe_id:
        await con.execute(f"select {_VINCULO} for update of v", conta.equipe_id)
    equipe = await _ler_equipe(con, conta)
    if equipe and not equipe.representa:
        raise SoRepresentante
    if impedimento := equipe.impedimento if equipe else "sem_equipe":
        raise Conflito(impedimento, _RECUSAS[impedimento])


@dataclass(frozen=True)
class _AEnviar:
    entity_id: UUID
    versao: int
    alterado: str
    incompleto: str | None


# Travado até o fim da transação: nenhuma edição entra entre a conferência e o envio.
async def _ler_a_enviar(
    con: Conexao, conta: Conta, chaves: Chaves, tipo: TipoDocumento, plano_id: str | None
) -> _AEnviar:
    if tipo == "plano":
        plano = await ler_plano(con, conta, chaves, plano_id or "", travar=True)
        if not plano:
            raise NaoEncontrado("Plano não encontrado.")
        falta = "O plano ainda tem pontos essenciais a preencher." if pendencias(plano.plano) else None
        return _AEnviar(plano.entity_id, plano.versao, "Um colega atualizou o plano.", falta)
    texto = await ler_texto(con, conta, chaves, tipo, travar=True)
    if not texto:
        raise NaoEncontrado("Documento não encontrado.")
    falta = "O documento ainda tem seções a preencher." if faltas(texto.secoes, tipo) else None
    return _AEnviar(texto.entity_id, texto.versao, "Um colega atualizou o documento.", falta)


async def _enviar(
    con: Conexao, conta: Conta, chaves: Chaves, tipo: TipoDocumento, plano_id: str | None, versao: str
) -> Efeito:
    await voltar_ao_app(con)
    await _conferir_quem_envia(con, conta)
    await assumir_conta(con, "app_agent_rw", conta.account_hash)
    lido = await _ler_a_enviar(con, conta, chaves, tipo, plano_id)
    (await ler_ciclo(con, conta.account_hash, tipo)).conferir_envio(lido.entity_id)
    if versao != f"{lido.entity_id}.{lido.versao}":
        raise Conflito("documento_alterado", f"{lido.alterado} Confira o texto e envie de novo.")
    if lido.incompleto:
        raise Conflito("documento_incompleto", lido.incompleto)
    enviado = await con.fetchrow(
        "with documento as (select natural_key_hash, canonical_fingerprint from entities.entity_registry"
        " where account_hash = $1 and entity_id = $4)"
        " insert into entities.documento_envios"
        " (account_hash, equipe_id, tipo, entity_id, versao, natural_key_hash, enviado_por)"
        " select $1, $2, $3, $4, $5, natural_key_hash, $6 from documento"
        " returning id, (select canonical_fingerprint from documento) as impressao",
        conta.account_hash,
        conta.equipe_id,
        tipo,
        lido.entity_id,
        lido.versao,
        conta.usuario_id,
    )
    assert enviado
    # O conteúdo não muda com o envio: a impressão de antes e a de depois são a mesma.
    impressao: str = enviado["impressao"]
    envio: UUID = enviado["id"]
    return Efeito(lido.entity_id, lido.versao, 201, impressao, impressao, {"envio": str(envio)})


async def enviar(
    pool: Pool,
    chaves: Chaves,
    acesso: Acesso | None,
    tipo: TipoDocumento,
    plano_id: str | None,
    versao: str,
    chave: str,
) -> None:
    """Põe em avaliação a versão que a tela leu, no formato de `Plano-Versao`. Repetir com a mesma chave não muda nada."""
    if plano_id is not None and not id_valido(plano_id):
        raise NaoEncontrado("Plano não encontrado.")
    pedido = Pedido("documento.enviar", chave, {"tipo": tipo, "plano": plano_id, "versao": versao})

    async def na_conta(conta: Conta) -> None:
        r = await executar(pool, conta, pedido, lambda con: _enviar(con, conta, chaves, tipo, plano_id, versao))
        if not isinstance(r, Gravado):
            raise erro_da_gravacao(r)

    await na_conta_atual(lambda: _entrar(pool, chaves, acesso), na_conta)
