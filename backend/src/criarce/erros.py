"""Exceções compartilhadas e o que delas pode ir para o log."""

import asyncio
import errno
from typing import Literal


class ErroOperacional(Exception):
    """Mensagem escrita para quem opera o app: sem segredo, e-mail, conteúdo nem valores de consulta."""


class BancoIndisponivel(Exception):
    def __init__(self) -> None:
        super().__init__("Banco de dados indisponível")


class ChaveMestraError(ErroOperacional):
    def __init__(
        self,
        mensagem: str = "A chave mestra não corresponde à do banco. Rode `npm run db:migrar` "
        "(nos containers, `python -m criarce.operacao migrar`) e confira a pasta indicada em CHAVES_DIR.",
    ) -> None:
        super().__init__(mensagem)


class JsonInvalido(Exception):
    def __init__(self) -> None:
        super().__init__("JSON inválido")


class PlanoNaoEncontrado(Exception):
    def __init__(self) -> None:
        super().__init__("Plano não encontrado")


class ConviteNaoEncontrado(Exception):
    def __init__(self) -> None:
        super().__init__("Convite não encontrado")


class NaoEncontrado(Exception):
    """A mensagem vai para a tela."""


class NomeInvalido(Exception):
    def __init__(self) -> None:
        super().__init__("Nome ausente ou longo demais")


class SoRepresentante(Exception):
    """Também para o id de outra equipe, desconhecido ou fora do formato: a resposta não diz qual é o caso."""

    def __init__(self) -> None:
        super().__init__("Ação só da representante da equipe")


class SemVinculo(Exception):
    """Também para a startup que não existe: a resposta não diz qual é o caso."""

    def __init__(self) -> None:
        super().__init__("Mentor sem vínculo ativo com a startup")


class CampoInvalido(Exception):
    """A mensagem vai para a tela, junto do campo."""

    def __init__(self, campo: str, mensagem: str) -> None:
        super().__init__(mensagem)
        self.campo = campo


class LimiteDeEnvios(Exception):
    """A mensagem vai para a tela."""

    def __init__(self, mensagem: str, esperar_s: int) -> None:
        super().__init__(mensagem)
        self.esperar_s = esperar_s


class Conflito(Exception):
    """A mensagem vai para a tela; o motivo é o que a interface compara."""

    def __init__(self, motivo: str, mensagem: str) -> None:
        super().__init__(mensagem)
        self.motivo = motivo


class IdempotenciaError(Exception):
    def __init__(self, status: Literal[202, 409], mensagem: str, esperar_s: int | None = None) -> None:
        super().__init__(mensagem)
        self.status = status
        self.esperar_s = esperar_s


def em_andamento(esperar_s: int) -> IdempotenciaError:
    return IdempotenciaError(409, "Esta gravação ainda está em andamento. Tente novamente em instantes.", esperar_s)


def outro_documento(nome: str = "plano") -> Conflito:
    return Conflito("outro_documento", f"Este {nome} mudou de lugar. O seu texto não foi gravado.")


def fora_da_equipe() -> Conflito:
    return Conflito("fora_da_equipe", "Você não participa mais desta equipe. O texto não foi gravado.")


class ParticipacaoMudou(ErroOperacional):
    def __init__(self) -> None:
        super().__init__(
            "A pessoa entrou ou saiu de uma equipe durante a cópia, que não foi gravada. Repita o comando."
        )


class ContaDeOutroTipo(ErroOperacional):
    def __init__(self) -> None:
        super().__init__(
            "A conta é de mentor ou da equipe do CriarCE, e só contas de startup guardam documentos. Nada foi gravado."
        )


class PlanoDeColega(ErroOperacional):
    def __init__(self) -> None:
        super().__init__(
            "A equipe já tem um plano com este id, e ele não veio desta pessoa. "
            "Nada foi gravado, e o plano continua na origem."
        )


class CopiaDivergente(ErroOperacional):
    def __init__(self) -> None:
        super().__init__("A cópia de um documento não ficou igual ao original. Nada foi alterado.")


class ContaInativaError(Exception):
    def __init__(self) -> None:
        super().__init__("A conta não está ativa")


# Nome e código da causa raiz: a mensagem do PostgreSQL pode citar o valor recebido.
def sem_mensagem(erro: BaseException) -> dict[str, str]:
    for _ in range(5):
        # Sob o `TimeoutError` de conexão há um cancelamento, que esconderia o prazo.
        if erro.__cause__ is None or isinstance(erro.__cause__, asyncio.CancelledError):
            break
        erro = erro.__cause__
    codigo = getattr(erro, "sqlstate", None) or errno.errorcode.get(getattr(erro, "errno", None) or 0)
    dados = {"name": type(erro).__name__}
    if codigo:
        dados["code"] = str(codigo)
    if isinstance(erro, ErroOperacional):
        dados["message"] = str(erro)
    return dados
