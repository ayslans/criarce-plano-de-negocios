"""Rotas `/api/documentos`: a situação e o texto dos documentos da startup, o envio ao mentor e os pareceres."""

from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from criarce.banco import com_conta
from criarce.documentos import DA_STARTUP, TipoDocumento
from criarce.documentos.pareceres import ler_da_equipe
from criarce.documentos.repositorio import enviar, ler_documento
from criarce.documentos.textos import SECOES, TextoLido, TipoDeTexto, conferir_texto, ler, salvar_secao
from criarce.erros import CampoInvalido
from criarce.lista.repositorio import enviada_em
from criarce.login.dependencias import AcessoStartup
from criarce.login.rotas import ler_corpo
from criarce.login.sessoes import Acesso
from criarce.planos.rotas import FORMATO_VERSAO, chave_idempotencia, chaves_do_app, resposta_json
from criarce.seguranca.conta import abrir_conta

rotas = APIRouter()


class PedidoDeSecao(BaseModel):
    texto: object
    # Como veio em `versao`. Nula quando o documento ainda não existia.
    base: str | None


class PedidoDeEnvio(BaseModel):
    # Só do plano, o único com mais de um por conta.
    planoId: str | None = None
    # Como veio em `Plano-Versao`, no plano, ou em `versao`, nos outros dois.
    versao: str


def exigir_tipo(tipo: str) -> TipoDocumento:
    for conhecido in DA_STARTUP:
        if tipo == conhecido:
            return conhecido
    raise HTTPException(404, "Documento desconhecido.")


async def _ler(request: Request, acesso: Acesso | None, tipo: str) -> dict[str, object]:
    return (await ler_documento(request.app.state.pool, chaves_do_app(request.app), acesso, tipo)).model_dump()


@rotas.get("/api/documentos")
async def listar(request: Request, acesso: AcessoStartup) -> Response:
    login = request.app.state.config.login
    documentos = [await _ler(request, acesso, tipo) for tipo in DA_STARTUP]
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    conta = await abrir_conta(pool, chaves, acesso)
    async with com_conta(pool, conta.account_hash) as con:
        enviada = await enviada_em(con, conta.account_hash)
    lista = {"situacao": "recebida" if enviada else "aguardando", "enviadaEm": enviada}
    return resposta_json({"documentos": documentos, "lista": lista, "avisoPorEmail": bool(login and login.avisos)})


def exigir_tipo_de_texto(tipo: str) -> TipoDeTexto:
    for conhecido in SECOES:
        if tipo == conhecido:
            return conhecido
    raise HTTPException(404, "Documento desconhecido.")


def _texto_na_tela(tipo: TipoDeTexto, lido: TextoLido | None) -> Response:
    return resposta_json(
        {
            "tipo": tipo,
            "versao": f"{lido.entity_id}.{lido.versao}" if lido else None,
            "atualizadoEm": lido.atualizado_em if lido else None,
            "secoes": lido.secoes if lido else dict.fromkeys(SECOES[tipo], ""),
        }
    )


@rotas.get("/api/documentos/{tipo}")
async def ler_secoes(tipo: str, request: Request, acesso: AcessoStartup) -> Response:
    conhecido = exigir_tipo_de_texto(tipo)
    return _texto_na_tela(conhecido, await ler(request.app.state.pool, chaves_do_app(request.app), acesso, conhecido))


@rotas.patch("/api/documentos/{tipo}/secoes/{secao}")
async def gravar_secao(tipo: str, secao: str, request: Request, acesso: AcessoStartup) -> Response:
    conhecido = exigir_tipo_de_texto(tipo)
    if secao not in SECOES[conhecido]:
        raise HTTPException(404, "Seção desconhecida.")
    chave = chave_idempotencia(request)
    pedido = await ler_corpo(request, PedidoDeSecao, "Pedido inválido.")
    texto = conferir_texto(pedido.texto)
    lida = FORMATO_VERSAO.fullmatch(pedido.base) if pedido.base is not None else None
    if pedido.base is not None and not lida:
        raise CampoInvalido("base", "Envie em base o valor recebido em versao.")
    base = (UUID(lida[1]), int(lida[2])) if lida else None
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    return _texto_na_tela(conhecido, await salvar_secao(pool, chaves, acesso, conhecido, secao, texto, base, chave))


@rotas.post("/api/documentos/{tipo}/envio")
async def enviar_ao_mentor(tipo: str, request: Request, acesso: AcessoStartup) -> Response:
    conhecido = exigir_tipo(tipo)
    chave = chave_idempotencia(request)
    pedido = await ler_corpo(request, PedidoDeEnvio, "Pedido inválido.")
    if (pedido.planoId is not None) != (conhecido == "plano"):
        raise HTTPException(400, "Pedido inválido.")
    chaves = chaves_do_app(request.app)
    await enviar(request.app.state.pool, chaves, acesso, conhecido, pedido.planoId, pedido.versao, chave)
    return resposta_json(await _ler(request, acesso, tipo), 201)


@rotas.get("/api/documentos/{tipo}/pareceres")
async def listar_pareceres(tipo: str, request: Request, acesso: AcessoStartup) -> Response:
    exigir_tipo(tipo)
    pareceres = await ler_da_equipe(request.app.state.pool, chaves_do_app(request.app), acesso, tipo)
    return resposta_json({"pareceres": [parecer.model_dump(mode="json") for parecer in pareceres]})
