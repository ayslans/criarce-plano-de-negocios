"""Rotas `/api/plans`."""

import re
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response
from pydantic import AfterValidator, BaseModel, ValidationError

from criarce.erros import JsonInvalido, PlanoNaoEncontrado
from criarce.idempotencia import FORMATO_CHAVE
from criarce.login.dependencias import AcessoStartup
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import Base, PlanoLido, RepositorioPlanos
from criarce.planos.schema import SECOES, campos_recusados, id_valido, ler_json, serializar
from criarce.seguranca.canonico import ESPACOS_JS, json_js
from criarce.seguranca.chaves import Chaves, ler_chaves

rotas = APIRouter()

# Como `Plano-Versao` a escreve. O tamanho mantém o número dentro do inteiro do banco.
_FORMATO_BASE = re.compile(r"([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([1-9][0-9]{0,8})")
_LIMITE_PENDENTES = 20


def _nome(valor: str) -> str:
    nome = valor.strip(ESPACOS_JS)
    if not 1 <= len(nome) <= 120:
        raise ValueError("nome inválido")
    return nome


class NovoPlano(BaseModel):
    nome: Annotated[str, AfterValidator(_nome)]


# Um surrogate solto, que o schema aceita, quebraria o `JSONResponse`; aqui sai escapado, como no `JSON.stringify`.
def resposta_json(conteudo: Any, status: int = 200) -> Response:
    return Response(json_js(conteudo), status, media_type="application/json")


def _resposta_do_plano(lido: PlanoLido, status: int = 200) -> Response:
    resposta = resposta_json(serializar(lido.plano), status)
    resposta.headers["Plano-Versao"] = f"{lido.entity_id}.{lido.versao}"
    return resposta


def chaves_do_app(app: FastAPI) -> Chaves:
    """Lê o arquivo uma vez por processo. A ausência não fica memorizada: depois do `migrar`, já funciona."""
    if chaves := getattr(app.state, "chaves", None):
        return chaves  # type: ignore[no-any-return]
    app.state.chaves = ler_chaves(app.state.config.chaves_dir)
    return chaves_do_app(app)


def _repositorio(request: Request, acesso: Acesso | None) -> RepositorioPlanos:
    return RepositorioPlanos(request.app.state.pool, chaves_do_app(request.app), acesso)


def _chave_idempotencia(request: Request) -> str:
    # Cabeçalho repetido vira uma lista, como no `Headers` do JavaScript, e é recusado.
    chave = ", ".join(request.headers.getlist("idempotency-key"))
    if not FORMATO_CHAVE.fullmatch(chave):
        raise HTTPException(
            400,
            "Envie o cabeçalho Idempotency-Key com 16 a 128 caracteres: "
            "letras sem acento, números, dois-pontos, hífen ou sublinhado.",
        )
    return chave


def _pendentes(request: Request) -> tuple[str, ...]:
    if "plano-pendentes" not in request.headers:
        return ()
    lista = ",".join(request.headers.getlist("plano-pendentes")).split(",")
    chaves = tuple(chave.strip(" \t") for chave in lista)
    if len(chaves) > _LIMITE_PENDENTES or not all(map(FORMATO_CHAVE.fullmatch, chaves)):
        raise HTTPException(400, "Envie em Plano-Pendentes até 20 chaves de idempotência, separadas por vírgula.")
    return chaves


def _base(request: Request) -> Base | None:
    # Lidas antes, para que um valor malformado seja recusado mesmo sem a base.
    pendentes = _pendentes(request)
    if "plano-base" not in request.headers:
        return None
    base = _FORMATO_BASE.fullmatch(", ".join(request.headers.getlist("plano-base")))
    if not base:
        raise HTTPException(400, "Envie em Plano-Base o valor recebido em Plano-Versao.")
    return Base(UUID(base[1]), int(base[2]), pendentes)


def _issues(erro: ValidationError, secao: str = "") -> list[dict[str, Any]]:
    return [{"path": list(caminho), "message": "Valor inválido"} for caminho in campos_recusados(erro, secao)]


@rotas.get("/api/plans")
async def listar(request: Request, acesso: AcessoStartup) -> Response:
    return resposta_json(await _repositorio(request, acesso).listar())


@rotas.post("/api/plans")
async def criar(request: Request, acesso: AcessoStartup) -> Response:
    chave = _chave_idempotencia(request)
    repo = _repositorio(request, acesso)
    try:
        nome = NovoPlano.model_validate(ler_json(await request.body())).nome
    except (JsonInvalido, ValidationError) as erro:
        issues = _issues(erro) if isinstance(erro, ValidationError) else [{"path": [], "message": "JSON inválido"}]
        await repo.recusar("plano.criar", "corpo_invalido", chave)
        return resposta_json({"issues": issues}, 400)
    return _resposta_do_plano(await repo.criar(nome, chave), 201)


@rotas.get("/api/plans/{plano_id}")
async def obter(plano_id: str, request: Request, acesso: AcessoStartup) -> Response:
    lido = await _repositorio(request, acesso).obter(plano_id)
    if not lido:
        raise HTTPException(404, "Plano não encontrado")
    return _resposta_do_plano(lido)


@rotas.patch("/api/plans/{plano_id}/sections/{secao}")
async def salvar_secao(plano_id: str, secao: str, request: Request, acesso: AcessoStartup) -> Response:
    chave, base = _chave_idempotencia(request), _base(request)
    if not id_valido(plano_id):
        raise HTTPException(404, "Plano não encontrado")
    if secao not in SECOES:
        raise HTTPException(404, "Seção desconhecida")
    repo = _repositorio(request, acesso)
    try:
        dados = SECOES[secao].validate_python(ler_json(await request.body()))
    except (JsonInvalido, ValidationError) as erro:
        issues = _issues(erro, secao) if isinstance(erro, ValidationError) else [{"message": "JSON inválido"}]
        await repo.recusar("plano.salvar_secao", "corpo_invalido", chave)
        return resposta_json({"issues": issues}, 400)
    try:
        return _resposta_do_plano(await repo.salvar_secao(plano_id, secao, dados, chave, base))
    except PlanoNaoEncontrado:
        raise HTTPException(404, "Plano não encontrado") from None
