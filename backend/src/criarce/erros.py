"""Exceções compartilhadas e o que delas pode ir para o log."""

import errno
from typing import Literal

from pydantic import ValidationError

# As opções das uniões do plano entram no caminho do erro do Pydantic, e não no do Zod. Nenhum campo tem estes nomes.
_OPCOES = {"MEI", "SIMPLES", "PRESUMIDO", "REAL", "constrained-float", "literal['NA']"}


class ErroOperacional(Exception):
    """Mensagem escrita para quem opera o app: sem segredo, e-mail, conteúdo nem valores de consulta."""


class BancoIndisponivel(Exception):
    def __init__(self) -> None:
        super().__init__("Banco de dados indisponível")


class ChaveMestraError(ErroOperacional):
    def __init__(
        self,
        mensagem: str = "A chave mestra não corresponde à do banco. Rode `python -m criarce.operacao migrar` "
        "e confira a pasta indicada em CHAVES_DIR.",
    ) -> None:
        super().__init__(mensagem)


class JsonInvalido(Exception):
    def __init__(self) -> None:
        super().__init__("JSON inválido")


class PlanoNaoEncontrado(Exception):
    def __init__(self) -> None:
        super().__init__("Plano não encontrado")


class IdempotenciaError(Exception):
    def __init__(self, status: Literal[202, 409], mensagem: str, esperar_s: int | None = None) -> None:
        super().__init__(mensagem)
        self.status = status
        self.esperar_s = esperar_s


class ContaInativaError(Exception):
    def __init__(self) -> None:
        super().__init__("A conta não está ativa")


# Nome e código da causa raiz: a mensagem do PostgreSQL pode citar o valor recebido.
def sem_mensagem(erro: BaseException) -> dict[str, str]:
    for _ in range(5):
        if erro.__cause__ is None:
            break
        erro = erro.__cause__
    codigo = getattr(erro, "sqlstate", None) or errno.errorcode.get(getattr(erro, "errno", None) or 0)
    dados = {"name": type(erro).__name__}
    if codigo:
        dados["code"] = str(codigo)
    if isinstance(erro, ErroOperacional):
        dados["message"] = str(erro)
    return dados


# Só o caminho: a mensagem do Pydantic pode citar o valor recebido.
def campos_recusados(erro: ValidationError, secao: str = "") -> list[tuple[int | str, ...]]:
    fora = set() if secao == "avaliacoes" else _OPCOES
    caminhos = (tuple(p for p in e["loc"] if p not in fora) for e in erro.errors(include_input=False))
    return list(dict.fromkeys(caminhos))


def descrever(erro: BaseException) -> str:
    if isinstance(erro, ErroOperacional | ContaInativaError):
        return str(erro)
    if isinstance(erro, ValidationError):
        # As chaves de `avaliacoes` são texto livre.
        campos = (c[:1] if c[:1] == ("avaliacoes",) else c for c in campos_recusados(erro))
        return f"ValidationError: {', '.join(dict.fromkeys('.'.join(map(str, c)) for c in campos))}"
    dados = sem_mensagem(erro)
    return f"{dados['name']} ({dados['code']})" if "code" in dados else dados["name"]
