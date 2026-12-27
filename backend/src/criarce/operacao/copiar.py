"""Cópia de planos para uma conta, usada pela conversão, pela importação e pelo vínculo."""

from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from pydantic import ValidationError

from criarce.banco import Conexao, Pool, assumir_conta, voltar_ao_app
from criarce.erros import (
    Conflito,
    ContaDeOutroTipo,
    ContaInativaError,
    ErroOperacional,
    IdempotenciaError,
    JsonInvalido,
    ParticipacaoMudou,
    PlanoDeColega,
    fora_da_equipe,
    sem_mensagem,
)
from criarce.idempotencia import Efeito, Gravado, Pedido, Recusa, executar
from criarce.login.papeis import exigir_startup
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import foi_removido, gravar_plano, ler_plano, ler_trazido
from criarce.planos.schema import Plano, campos_recusados, id_valido, iso, serializar
from criarce.seguranca.canonico import hash_requisicao
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, abrir_conta, na_conta_atual

type Situacao = Literal["inseridos", "atualizados", "ignorados"]
type Obter = Callable[[str], Awaitable[Plano | None]]

_OPERACOES = {"importar": "plano.importar", "migracao": "plano.migrar", "vincular": "plano.vincular"}
# O banco já tem o plano, igual ou mais novo que a origem.
_JA_ATUAL = Recusa("destino_atual", 409)
# Recriar um plano removido devolveria a `sem-login` o que já foi vinculado a uma pessoa, e um arquivado, à conta
# pessoal o que já está na equipe.
_REMOVIDO = Recusa("destino_removido", 409)
# Só estes erros são de um plano: conteúdo fora do schema, arquivo que não é JSON, conta suspensa ou de outro tipo,
# equipe que mudou, id já usado por um colega e plano em avaliação ou aceito.
_DO_PLANO = (
    ValidationError,
    JsonInvalido,
    ContaInativaError,
    ContaDeOutroTipo,
    ParticipacaoMudou,
    PlanoDeColega,
    Conflito,
)


def descrever(erro: BaseException) -> str:
    if isinstance(erro, ErroOperacional | ContaInativaError | Conflito):
        return str(erro)
    if isinstance(erro, ValidationError):
        # As chaves de `avaliacoes` são texto livre.
        campos = (c[:1] if c[:1] == ("avaliacoes",) else c for c in campos_recusados(erro))
        return f"ValidationError: {', '.join(dict.fromkeys('.'.join(map(str, c)) for c in campos))}"
    dados = sem_mensagem(erro)
    return f"{dados['name']} ({dados['code']})" if "code" in dados else dados["name"]


@dataclass
class Resultado:
    inseridos: int = 0
    atualizados: int = 0
    ignorados: int = 0
    # Id e motivo.
    falhas: list[tuple[str, str]] = field(default_factory=list)

    def __str__(self) -> str:
        return (
            f"{self.inseridos} inseridos, {self.atualizados} atualizados, {self.ignorados} ignorados, "
            f"{len(self.falhas)} com falha."
        )


# A conta é da pessoa, ou de `sem-login`; o ator é o sistema, porque um comando não é uma sessão.
async def conta_do_sistema(pool: Pool, chaves: Chaves, usuario_id: UUID | None, ator_id: str) -> Conta:
    conta = await abrir_conta(pool, chaves, Acesso(usuario_id, "") if usuario_id else None)
    return replace(conta, ator_tipo="system", ator_id=ator_id)


async def na_conta_do_sistema[T](
    pool: Pool, chaves: Chaves, usuario_id: UUID | None, ator_id: str, gravar: Callable[[Conta], Awaitable[T]]
) -> T:
    """Abre a conta e grava. Se a pessoa entrar em uma equipe no meio, refaz nela."""
    try:
        return await na_conta_atual(lambda: conta_do_sistema(pool, chaves, usuario_id, ator_id), gravar)
    # As mensagens de `na_conta_atual` são para quem usa o app. O outro `Conflito` é o da pausa do documento.
    except (Conflito, IdempotenciaError) as erro:
        if isinstance(erro, Conflito) and erro.motivo != fora_da_equipe().motivo:
            raise
        raise ParticipacaoMudou from None


# O pedido identifica a versão da origem, não o conteúdo: uma seção nova no schema não pode parecer divergência.
# `versao` só existe quando a origem está no banco; ela muda a cada gravação, mesmo que a data não mude.
def pedido_da_versao(conta: Conta, prefixo: str, operacao: str, plano: Plano, versao: int | None = None) -> Pedido:
    conteudo: dict[str, object] = {"id": plano.id, "atualizadoEm": plano.atualizadoEm}
    if versao is not None:
        conteudo["versao"] = versao
    # A conta da equipe é de várias pessoas, e duas podem ter planos com o mesmo id e a mesma data.
    if conta.equipe_id:
        conteudo["dono"] = str(conta.usuario_id)
    return Pedido(operacao, f"{prefixo}:{hash_requisicao(conta.dek, operacao, conteudo)}", conteudo)


# O ledger guarda de quem era o plano que um destes comandos gravou na equipe, e não muda com as edições seguintes.
async def _veio_da_pessoa(con: Conexao, conta: Conta, entity_id: UUID) -> bool:
    veio: bool = await con.fetchval(
        "select exists (select from ledger.transactions where account_hash = $1 and entity_id = $2"
        " and status = 'committed' and payload_delta->>'dono' = $3)",
        conta.account_hash,
        entity_id,
        str(conta.usuario_id),
    )
    return veio


async def copiar(
    pool: Pool,
    conta: Conta,
    chaves: Chaves,
    plano: Plano,
    prefixo: Literal["importar", "migracao", "vincular"],
    versao: int | None = None,
) -> Situacao | None:
    """`None` é gravação recusada."""

    async def efeito(con: Conexao) -> Efeito | Recusa:
        if conta.usuario_id:
            # A participação já está travada, e o tipo só muda com ela. Só o papel do app lê `users`.
            await voltar_ao_app(con)
            await exigir_startup(con, conta.usuario_id)
            await assumir_conta(con, "app_agent_rw", conta.account_hash)
        # Na equipe, o mesmo id pode ser o de outro plano: vale primeiro o que a própria pessoa trouxe.
        trazido = await ler_trazido(con, conta, chaves, plano.id)
        lido = trazido or await ler_plano(con, conta, chaves, plano.id, travar=True)
        # É erro, e não recusa, para a chave não guardar o resultado: a equipe pode mudar.
        if conta.equipe_id and lido and not trazido and not await _veio_da_pessoa(con, conta, lido.entity_id):
            raise PlanoDeColega
        atual = lido.plano if lido else None
        # A data não diz qual vale, e o vínculo removeria a origem.
        # É erro, e não recusa, para a chave não guardar o resultado.
        if (
            prefixo == "vincular"
            and atual
            and atual.atualizadoEm == plano.atualizadoEm
            and {**serializar(atual), "id": plano.id} != serializar(plano)
        ):
            raise ErroOperacional(
                "A pessoa já tem este plano com a mesma data e conteúdo diferente. O plano sem dono não foi alterado. "
                "Para manter a versão dela, a pessoa salva o plano uma vez e você repete o comando."
            )
        if atual and plano.atualizadoEm <= atual.atualizadoEm:
            return _JA_ATUAL
        # O vínculo é um pedido explícito e remove a origem em seguida: precisa sempre deixar o plano no destino.
        if not atual and prefixo != "vincular" and await foi_removido(con, conta, chaves, plano.id):
            return _REMOVIDO
        # Com alias, o conteúdo vai para o plano canônico e mantém o id dele.
        novo = plano.model_copy(update={"id": atual.id}) if atual else plano
        gravado = await gravar_plano(con, conta, chaves, novo, 200 if atual else 201)
        return replace(gravado, delta={"dono": str(conta.usuario_id)}) if conta.equipe_id else gravado

    r = await executar(pool, conta, pedido_da_versao(conta, prefixo, _OPERACOES[prefixo], plano, versao), efeito)
    if isinstance(r, Gravado) and r.tipo == "executado":
        return "inseridos" if r.status == 201 else "atualizados"
    sem_novidade = isinstance(r, Recusa) and r.motivo in (_JA_ATUAL.motivo, _REMOVIDO.motivo)
    return "ignorados" if isinstance(r, Gravado) or sem_novidade else None


# shortcut: só datas ISO 8601, como as que o app grava; o `Date.parse` aceita outras. A recusada vira falha do plano.
def _normalizar(data: str) -> str:
    instante = datetime.fromisoformat(data)
    # Como no JavaScript, sem hora a data é UTC, e com hora sem fuso é a local.
    return iso((instante.replace(tzinfo=UTC) if len(data) == 10 else instante).astimezone(UTC))


async def _copiar_um(plano_id: str, obter: Obter, gravar: Callable[[Plano], Awaitable[Situacao | None]]) -> str:
    plano = await obter(plano_id)
    if not plano:
        return "plano não encontrado na origem"
    if not id_valido(plano.id):
        return "id de plano inválido"
    try:
        datas = {"criadoEm": _normalizar(plano.criadoEm), "atualizadoEm": _normalizar(plano.atualizadoEm)}
    # Sem fuso, o Windows responde com `OSError` a uma data fora do intervalo.
    except (ValueError, OverflowError, OSError):
        return "data inválida"
    return await gravar(plano.model_copy(update=datas)) or "gravação recusada"


# Cada plano roda em transação própria, com a linha bloqueada; defeito em um plano não interrompe os demais.
async def copiar_cada(
    ids: Iterable[str], obter: Obter, gravar: Callable[[Plano], Awaitable[Situacao | None]]
) -> Resultado:
    resultado = Resultado()
    for plano_id in ids:
        try:
            situacao = await _copiar_um(plano_id, obter, gravar)
        # Sem banco, sem disco ou com outra chave, a falha não é do plano:
        # seguir daria uma conversão incompleta por concluída.
        except _DO_PLANO as erro:
            situacao = descrever(erro)
        if situacao in ("inseridos", "atualizados", "ignorados"):
            setattr(resultado, situacao, getattr(resultado, situacao) + 1)
        else:
            resultado.falhas.append((plano_id, situacao))
    return resultado
