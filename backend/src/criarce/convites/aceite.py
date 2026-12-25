"""Consulta e aceite de um convite pela pessoa da sessão."""

from dataclasses import dataclass
from uuid import UUID

from fastapi import HTTPException

from criarce.auditoria import registrar_ato
from criarce.banco import Conexao, Pool, conexao
from criarce.convites.repositorio import TipoConvite
from criarce.erros import Conflito
from criarce.login.cripto import hash_token
from criarce.login.papeis import tem_documentos
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import travar_pessoas

_INDISPONIVEL = "Este convite não está mais disponível. Peça um novo a quem convidou você."
_OUTRO_EMAIL = "Este convite é de outro e-mail. Para aceitar, entre com o e-mail que recebeu o convite."
_OUTRO_USO = "Esta conta já é usada de outra forma. Entre com outro e-mail e peça um novo convite."


@dataclass(frozen=True)
class _Valido:
    convite_id: UUID
    tipo: TipoConvite
    nome: str | None
    # Pela mesma pessoa: a resposta do aceite pode ter se perdido.
    ja_aceito: bool


# A recusa sai como `Conflito`. Ao aceitar, trava o convite, a participação e a linha da pessoa, nesta ordem, e só
# então confere: um documento ou uma equipe que esteja chegando aparece aqui.
async def _conferir(con: Conexao, chaves: Chaves, usuario_id: UUID, token: str, *, travar: bool = False) -> _Valido:
    trava = " for update" if travar else ""
    convite = await con.fetchrow(
        "select id, tipo, email, aceito_por, aceito_em, cancelado_em is null and expira_em > clock_timestamp() as vale"
        f" from convites where token_hash = $1{trava}",
        hash_token(token),
    )
    if not convite or convite["tipo"] != "mentor":
        raise Conflito("indisponivel", _INDISPONIVEL)
    if travar:
        await travar_pessoas(con, [usuario_id])
    pessoa = await con.fetchrow(
        f"select email, email_verified, name, tipo, acesso_encerrado_em from users where id = $1{trava}", usuario_id
    )
    assert pessoa
    valido = _Valido(convite["id"], "mentor", pessoa["name"], convite["aceito_em"] is not None)
    if valido.ja_aceito:
        # Com o acesso encerrado depois do aceite, só um convite novo serve.
        if convite["aceito_por"] != usuario_id or pessoa["acesso_encerrado_em"]:
            raise Conflito("indisponivel", _INDISPONIVEL)
        return valido
    if not convite["vale"]:
        raise Conflito("indisponivel", _INDISPONIVEL)
    if not pessoa["email_verified"] or pessoa["email"].strip(ESPACOS_JS).lower() != convite["email"]:
        raise Conflito("outro_email", _OUTRO_EMAIL)
    if pessoa["tipo"] == "criarce" or await tem_documentos(con, chaves, usuario_id):
        raise Conflito("recusado", _OUTRO_USO)
    return valido


async def consultar(pool: Pool, chaves: Chaves, usuario_id: UUID, token: str) -> dict[str, str | None]:
    try:
        async with conexao(pool) as con, con.transaction(isolation="read_committed"):
            valido = await _conferir(con, chaves, usuario_id, token)
    except Conflito as recusa:
        situacao: dict[str, str | None] = {"situacao": recusa.motivo.replace("_", "-")}
        return {**situacao, "texto": str(recusa)} if recusa.motivo == "recusado" else situacao
    nome = (valido.nome or "").strip(ESPACOS_JS)[:120] or None
    return {"situacao": "valido", "tipo": valido.tipo, "nomeSugerido": nome}


# `account_hash` é o da conta pessoal de quem aceita, já aberta.
async def aceitar(
    pool: Pool, chaves: Chaves, account_hash: str, usuario_id: UUID, token: str, nome: str
) -> TipoConvite:
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        valido = await _conferir(con, chaves, usuario_id, token, travar=True)
        if valido.ja_aceito:
            return valido.tipo
        if not 1 <= len(nome) <= 120:
            raise HTTPException(400, "Informe seu nome, com até 120 caracteres.")
        await con.execute(
            "update users set tipo = 'mentor', name = $2, acesso_encerrado_em = null, updated_at = clock_timestamp()"
            " where id = $1",
            usuario_id,
            nome,
        )
        await con.execute(
            "update convites set aceito_por = $2, aceito_em = clock_timestamp() where id = $1",
            valido.convite_id,
            usuario_id,
        )
        await registrar_ato(con, account_hash, "convite.aceitar", convite=str(valido.convite_id))
    return valido.tipo
