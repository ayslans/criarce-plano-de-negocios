"""O ciclo de um documento: a situação sai do último envio e do último parecer dele, e nunca é gravada."""

from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal
from uuid import UUID

from criarce.banco import Conexao
from criarce.erros import Conflito, NaoEncontrado

type Situacao = Literal["nao-iniciado", "em-preenchimento", "em-avaliacao", "ajustes", "aceito"]
type Resultado = Literal["aceito", "ajustes"]


@dataclass(frozen=True)
class Envio:
    id: UUID
    entity_id: UUID
    versao: int
    enviado_em: datetime


@dataclass(frozen=True)
class ParecerDado:
    id: UUID
    resultado: Resultado
    prazo: date | None
    registrado_em: datetime


def _pausa(resultado: Resultado | None) -> Conflito | None:
    if resultado == "ajustes":
        return None
    if resultado == "aceito":
        return Conflito("documento_aceito", "Este documento foi aceito e fica só para leitura.")
    return Conflito(
        "documento_em_avaliacao", "Este documento está em avaliação. A edição volta quando o parecer chegar."
    )


@dataclass(frozen=True)
class Ciclo:
    envio: Envio | None = None
    # O último do último envio.
    parecer: ParecerDado | None = None

    def situacao(self, tem_documento: bool) -> Situacao:
        if not self.envio:
            return "em-preenchimento" if tem_documento else "nao-iniciado"
        return self.parecer.resultado if self.parecer else "em-avaliacao"

    def conferir_envio(self, entity_id: UUID) -> None:
        if not self.envio:
            return
        if pausa := _pausa(self.parecer.resultado if self.parecer else None):
            raise pausa
        if self.envio.entity_id != entity_id:
            raise Conflito("outro_plano", "A avaliação já acompanha outro plano. Envie o mesmo do primeiro envio.")

    def conferir_parecer(self, resultado: Resultado, envio_lido: UUID, parecer_visto: UUID | None) -> None:
        if not self.envio:
            raise NaoEncontrado("Este documento ainda não foi enviado.")
        if envio_lido != self.envio.id:
            raise Conflito(
                "documento_alterado",
                "A startup enviou o documento de novo. Leia o texto atual antes de avaliar.",
            )
        # Sem parecer neste envio, o último visto é de um envio anterior, e nada mudou desde a leitura.
        if self.parecer and parecer_visto != self.parecer.id:
            raise Conflito("parecer_alterado", "Este documento já recebeu outro parecer. Confira o histórico.")
        if resultado == "aceito" and self.situacao(True) == "ajustes":
            raise Conflito("aguarda_novo_envio", "O aceite fica disponível depois do novo envio.")


async def ler_ciclo(con: Conexao, account_hash: str, tipo: str) -> Ciclo:
    """Na conta já assumida por quem chama."""
    linha = await con.fetchrow(
        "select e.id, e.entity_id, e.versao, e.enviado_em, p.id as parecer_id, p.resultado, p.prazo, p.registrado_em"
        " from entities.documento_envios e"
        " left join entities.pareceres p on p.account_hash = e.account_hash and p.envio_id = e.id"
        " where e.account_hash = $1 and e.tipo = $2 order by e.ordem desc, p.ordem desc limit 1",
        account_hash,
        tipo,
    )
    if not linha:
        return Ciclo()
    envio = Envio(linha["id"], linha["entity_id"], linha["versao"], linha["enviado_em"])
    if not linha["parecer_id"]:
        return Ciclo(envio)
    return Ciclo(envio, ParecerDado(linha["parecer_id"], linha["resultado"], linha["prazo"], linha["registrado_em"]))


async def exigir_editavel(con: Conexao, account_hash: str, entity_id: UUID) -> None:
    """Lança `Conflito` durante a pausa. Só depois de travar a linha do documento, que o envio e o parecer travam."""
    linha = await con.fetchrow(
        "select p.resultado from entities.documento_envios e"
        " left join entities.pareceres p on p.account_hash = e.account_hash and p.envio_id = e.id"
        " where e.account_hash = $1 and e.entity_id = $2 order by e.ordem desc, p.ordem desc limit 1",
        account_hash,
        entity_id,
    )
    if linha and (pausa := _pausa(linha["resultado"])):
        raise pausa
