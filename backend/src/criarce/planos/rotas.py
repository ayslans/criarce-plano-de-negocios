"""Rotas `/api/plans`."""

from typing import Annotated, Any

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response
from pydantic import AfterValidator, BaseModel, ValidationError

from criarce.erros import ChaveMestraError, JsonInvalido, PlanoNaoEncontrado
from criarce.idempotencia import FORMATO_CHAVE
from criarce.login.dependencias import AcessoAtual
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.schema import SECOES, id_valido, ler_json, serializar
from criarce.seguranca.canonico import ESPACOS_JS, json_js
from criarce.seguranca.chaves import Chaves, derivar_chaves, ler_mestra

rotas = APIRouter()

# As opções das uniões entram no caminho do erro do Pydantic, e não no do Zod. Nenhum campo tem estes nomes.
_OPCOES = {"MEI", "SIMPLES", "PRESUMIDO", "REAL", "constrained-float", "literal['NA']"}


def _nome(valor: str) -> str:
    nome = valor.strip(ESPACOS_JS)
    # O `max(120)` do Zod conta unidades UTF-16.
    if not 1 <= len(nome.encode("utf-16-le", "surrogatepass")) // 2 <= 120:
        raise ValueError("nome inválido")
    return nome


class NovoPlano(BaseModel):
    nome: Annotated[str, AfterValidator(_nome)]


# Um surrogate solto, que o schema aceita, quebraria o `JSONResponse`; aqui sai escapado, como no `JSON.stringify`.
def _json(conteudo: Any, status: int = 200) -> Response:
    return Response(json_js(conteudo), status, media_type="application/json")


def chaves_do_app(app: FastAPI) -> Chaves:
    """Lê o arquivo uma vez por processo. A ausência não fica memorizada: depois do `migrar`, já funciona."""
    if chaves := getattr(app.state, "chaves", None):
        return chaves  # type: ignore[no-any-return]
    try:
        mestra = ler_mestra(app.state.config.chaves_dir)
    except Exception as erro:
        raise ChaveMestraError from erro
    if not mestra:
        raise ChaveMestraError
    app.state.chaves = derivar_chaves(mestra)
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


# Só o caminho: a mensagem do Pydantic pode citar o valor recebido.
def _issues(erro: ValidationError, secao: str = "") -> list[dict[str, Any]]:
    fora = set() if secao == "avaliacoes" else _OPCOES
    caminhos = dict.fromkeys(tuple(p for p in e["loc"] if p not in fora) for e in erro.errors(include_input=False))
    return [{"path": list(caminho), "message": "Valor inválido"} for caminho in caminhos]


@rotas.get("/api/plans")
async def listar(request: Request, acesso: AcessoAtual) -> Response:
    return _json(await _repositorio(request, acesso).listar())


@rotas.post("/api/plans")
async def criar(request: Request, acesso: AcessoAtual) -> Response:
    chave = _chave_idempotencia(request)
    repo = _repositorio(request, acesso)
    try:
        nome = NovoPlano.model_validate(ler_json(await request.body())).nome
    except (JsonInvalido, ValidationError) as erro:
        issues = _issues(erro) if isinstance(erro, ValidationError) else [{"path": [], "message": "JSON inválido"}]
        await repo.recusar("plano.criar", "corpo_invalido", chave)
        return _json({"issues": issues}, 400)
    return _json(serializar(await repo.criar(nome, chave)), 201)


@rotas.get("/api/plans/{plano_id}")
async def obter(plano_id: str, request: Request, acesso: AcessoAtual) -> Response:
    plano = await _repositorio(request, acesso).obter(plano_id)
    if not plano:
        raise HTTPException(404, "Plano não encontrado")
    return _json(serializar(plano))


@rotas.patch("/api/plans/{plano_id}/sections/{secao}")
async def salvar_secao(plano_id: str, secao: str, request: Request, acesso: AcessoAtual) -> Response:
    chave = _chave_idempotencia(request)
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
        return _json({"issues": issues}, 400)
    try:
        return _json(serializar(await repo.salvar_secao(plano_id, secao, dados, chave)))
    except PlanoNaoEncontrado:
        raise HTTPException(404, "Plano não encontrado") from None
