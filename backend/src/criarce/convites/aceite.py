"""Consulta e aceite de um convite pela pessoa da sessão."""

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from criarce.auditoria import registrar_ato
from criarce.banco import Conexao, Pool, conexao
from criarce.convites.repositorio import TipoConvite
from criarce.documentos.repositorio import listar_documentos
from criarce.documentos.textos import tipos_ativos
from criarce.equipes.nome import abrir_nome
from criarce.equipes.repositorio import entrar
from criarce.erros import Conflito, NomeInvalido
from criarce.login.cripto import hash_token
from criarce.login.papeis import tem_documentos
from criarce.login.sessoes import Acesso
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import Conta, abrir_conta_da_equipe, sujeito_da_equipe, travar_pessoas

_INDISPONIVEL = "Este convite não está mais disponível. Peça um novo a quem convidou você."
_OUTRO_EMAIL = "Este convite é de outro e-mail. Para aceitar, entre com o e-mail que recebeu o convite."
_OUTRO_USO = "Esta conta já é usada de outra forma. Entre com outro e-mail e peça um novo convite."
_EM_EQUIPE = "Você já participa de uma equipe. Saia dela para aceitar este convite."

# De cada recusa de `_conferir`.
_SITUACOES = {"indisponivel": "indisponivel", "outro_email": "outro-email", "recusado": "recusado"}


@dataclass(frozen=True)
class _Valido:
    convite_id: UUID
    tipo: TipoConvite
    nome: str | None
    # Do convite de equipe.
    equipe_id: UUID | None
    nome_da_equipe: bytes | None
    # Pela mesma pessoa: a resposta do aceite pode ter se perdido.
    ja_aceito: bool


# Na ordem de `travar_pessoas`. O `equipe_id` não muda, e o de mentor, nulo, não trava equipe alguma.
async def _travar(con: Conexao, usuario_id: UUID, token_hash: str) -> None:
    equipe_id = await con.fetchval("select equipe_id from convites where token_hash = $1", token_hash)
    await con.execute("select from equipes where id = $1 for update", equipe_id)
    await con.execute("select from convites where token_hash = $1 for update", token_hash)
    await travar_pessoas(con, [usuario_id])
    await con.execute("select from users where id = $1 for update", usuario_id)


# A recusa sai como `Conflito`. Para aceitar, chame antes `_travar`: a leitura vem depois das travas, e um documento,
# uma equipe ou um cancelamento que estava chegando aparece aqui.
async def _conferir(con: Conexao, chaves: Chaves, usuario_id: UUID, token_hash: str) -> _Valido:
    convite = await con.fetchrow(
        "select c.id, c.tipo, c.equipe_id, c.email, c.aceito_por, c.aceito_em, e.nome_envelope,"
        " c.cancelado_em is null and c.expira_em > clock_timestamp() and e.encerrada_em is null as vale"
        " from convites c left join equipes e on e.id = c.equipe_id where c.token_hash = $1",
        token_hash,
    )
    if not convite:
        raise Conflito("indisponivel", _INDISPONIVEL)
    pessoa = await con.fetchrow(
        "select u.email, u.email_verified, u.name, u.tipo, u.acesso_encerrado_em, p.equipe_id from users u"
        " left join equipe_pessoas p on p.usuario_id = u.id and p.saida_em is null where u.id = $1",
        usuario_id,
    )
    assert pessoa
    de_equipe = convite["tipo"] == "equipe"
    aceito = convite["aceito_em"] is not None
    valido = _Valido(
        convite["id"], convite["tipo"], pessoa["name"], convite["equipe_id"], convite["nome_envelope"], aceito
    )
    if aceito:
        # Depois de sair da equipe, ou com o acesso encerrado, só um convite novo serve.
        continua = pessoa["equipe_id"] == convite["equipe_id"] if de_equipe else not pessoa["acesso_encerrado_em"]
        if convite["aceito_por"] != usuario_id or not continua:
            raise Conflito("indisponivel", _INDISPONIVEL)
        return valido
    if not convite["vale"]:
        raise Conflito("indisponivel", _INDISPONIVEL)
    if not pessoa["email_verified"] or pessoa["email"].strip(ESPACOS_JS).lower() != convite["email"]:
        raise Conflito("outro_email", _OUTRO_EMAIL)
    if de_equipe:
        if pessoa["tipo"] != "startup" or pessoa["acesso_encerrado_em"]:
            raise Conflito("recusado", _OUTRO_USO)
        if pessoa["equipe_id"]:
            raise Conflito("recusado", _EM_EQUIPE)
    elif pessoa["tipo"] == "criarce" or await tem_documentos(con, chaves, usuario_id):
        raise Conflito("recusado", _OUTRO_USO)
    return valido


async def consultar(pool: Pool, chaves: Chaves, acesso: Acesso, token: str) -> dict[str, Any]:
    try:
        async with conexao(pool) as con, con.transaction(isolation="read_committed"):
            valido = await _conferir(con, chaves, acesso.usuario_id, hash_token(token))
    except Conflito as recusa:
        situacao = {"situacao": _SITUACOES[recusa.motivo]}
        return {**situacao, "texto": str(recusa)} if recusa.motivo == "recusado" else situacao
    base = {"situacao": "valido", "tipo": valido.tipo}
    if not valido.equipe_id or not valido.nome_da_equipe:
        return {**base, "nomeSugerido": (valido.nome or "").strip(ESPACOS_JS)[:120] or None}
    # Quem já aceitou não tem mais o que levar: a lista seria a da equipe.
    documentos = [] if valido.ja_aceito else await listar_documentos(pool, chaves, acesso)
    da_equipe = await tipos_ativos(pool, account_hash(chaves, sujeito_da_equipe(valido.equipe_id)))
    seus = {documento["tipo"] for documento in documentos}
    return {
        **base,
        "startup": abrir_nome(chaves, valido.equipe_id, valido.nome_da_equipe),
        "documentos": documentos,
        # Dos tipos que a pessoa também tem, os que a equipe já escreveu: o dela ficará guardado.
        "repetidos": [tipo for tipo in da_equipe if tipo in seus],
    }


# `pessoal` é a conta de quem aceita, já aberta.
async def aceitar(pool: Pool, chaves: Chaves, acesso: Acesso, pessoal: Conta, token: str, nome: str) -> TipoConvite:
    usuario_id, token_hash = acesso.usuario_id, hash_token(token)
    # Sem travas: a conta da equipe abre antes da transação, e só para quem pode aceitar.
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        equipe_id = (await _conferir(con, chaves, usuario_id, token_hash)).equipe_id
    equipe = await abrir_conta_da_equipe(pool, chaves, equipe_id, acesso) if equipe_id else None

    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        await _travar(con, usuario_id, token_hash)
        valido = await _conferir(con, chaves, usuario_id, token_hash)
        if valido.ja_aceito:
            return valido.tipo
        if equipe:
            await entrar(con, chaves, pessoal, equipe, valido.convite_id)
        else:
            await _virar_mentor(con, pessoal, usuario_id, valido.convite_id, nome)
        await con.execute(
            "update convites set aceito_por = $2, aceito_em = clock_timestamp() where id = $1",
            valido.convite_id,
            usuario_id,
        )
    return valido.tipo


async def _virar_mentor(con: Conexao, pessoal: Conta, usuario_id: UUID, convite_id: UUID, nome: str) -> None:
    if not 1 <= len(nome) <= 120:
        raise NomeInvalido
    await con.execute(
        "update users set tipo = 'mentor', name = $2, acesso_encerrado_em = null, updated_at = clock_timestamp()"
        " where id = $1",
        usuario_id,
        nome,
    )
    await registrar_ato(con, pessoal.account_hash, "convite.aceitar", convite=str(convite_id))
