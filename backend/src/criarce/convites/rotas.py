"""Rotas `/api/convites`, da pessoa convidada, e o que as rotas de quem convida têm em comum."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from pydantic import AfterValidator, BaseModel

from criarce.config import ConfigLogin
from criarce.convites import aceite
from criarce.convites.repositorio import Convite, TipoConvite, marcar_envio
from criarce.erros import Conflito
from criarce.login.dependencias import AcessoAtual, origem_do_app
from criarce.login.email import enviar_email
from criarce.login.google import sem_surrogate
from criarce.login.rotas import ler_corpo
from criarce.login.sessoes import Acesso
from criarce.planos.rotas import chaves_do_app
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.conta import Conta, abrir_conta_pessoal, conferir_chave_mestra

rotas = APIRouter()

_ABERTURAS: dict[TipoConvite, str] = {
    "mentor": "Você recebeu um convite para atuar na mentoria da Jornada Hard, do CriarCE.",
    "equipe": "Você recebeu um convite para participar da equipe de uma startup na Jornada Hard, do CriarCE.",
}
_AVISO = (
    "O convite vale por 7 dias e funciona uma vez, com este endereço de e-mail. "
    "Se você não esperava este convite, ignore esta mensagem."
)


# O PostgreSQL não guarda o caractere nulo.
def _nome(valor: str) -> str:
    if "\0" in valor:
        raise ValueError("nome inválido")
    return sem_surrogate(valor).strip(ESPACOS_JS)


class PedidoDeConsulta(BaseModel):
    token: Annotated[str, AfterValidator(sem_surrogate)]


class PedidoDeAceite(PedidoDeConsulta):
    nome: Annotated[str, AfterValidator(_nome)] = ""


# A pessoal, mesmo com equipe: a auditoria do ato é de quem o fez.
# Antes da transação do ato: abrir a conta usa conexões próprias.
async def conta_de_quem_age(request: Request, acesso: Acesso) -> Conta:
    chaves = chaves_do_app(request.app)
    await conferir_chave_mestra(request.app.state.pool, chaves)
    return await abrir_conta_pessoal(request.app.state.pool, chaves, acesso)


def exigir_envio(request: Request) -> tuple[ConfigLogin, str]:
    login: ConfigLogin | None = request.app.state.config.login
    if not login or not login.resend_api_key:
        raise Conflito(
            "email_nao_configurado",
            "O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso.",
        )
    return login, login.resend_api_key


# Depois do commit e sem conexão presa: o Resend pode levar segundos.
# O token vai depois de `#`, que o navegador não manda ao servidor. O texto não cita quem convidou.
async def enviar(request: Request, convite: Convite, tipo: TipoConvite, token: str) -> Convite:
    login, chave = exigir_envio(request)
    assert convite.email
    link = f"{origem_do_app(login.app_url)}/convite#{token}"
    enviado = await enviar_email(
        request.app.state.http,
        chave,
        login.resend_from,
        convite.email,
        "Convite para a Jornada Hard, do CriarCE",
        f"{_ABERTURAS[tipo]}\n\n{link}\n\n{_AVISO}",
        f'<p>{_ABERTURAS[tipo]}</p><p><a href="{link}">{link}</a></p><p>{_AVISO}</p>',
    )
    return await marcar_envio(request.app.state.pool, convite.id, enviado)


# O limite por IP das duas rotas fica em docker/nginx.conf.
@rotas.post("/api/convites/consultar")
async def consultar(request: Request, acesso: AcessoAtual) -> dict[str, str | None]:
    if not acesso:
        raise HTTPException(404)
    token = (await ler_corpo(request, PedidoDeConsulta, "Pedido inválido.")).token
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    # Com outra chave, o hash da conta mudaria, e os documentos da pessoa não seriam vistos.
    await conferir_chave_mestra(pool, chaves)
    return await aceite.consultar(pool, chaves, acesso.usuario_id, token)


@rotas.post("/api/convites/aceitar")
async def aceitar(request: Request, acesso: AcessoAtual) -> dict[str, TipoConvite]:
    if not acesso:
        raise HTTPException(404)
    pedido = await ler_corpo(request, PedidoDeAceite, "Pedido inválido.")
    conta = await conta_de_quem_age(request, acesso)
    pool, chaves = request.app.state.pool, chaves_do_app(request.app)
    tipo = await aceite.aceitar(pool, chaves, conta.account_hash, acesso.usuario_id, pedido.token, pedido.nome)
    return {"tipo": tipo}
