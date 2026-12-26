"""Quem acompanha cada startup, um mentor por vez, e o fim do acesso de um mentor.

`vincular`, `encerrar` e `encerrar_acesso` rodam na transação de quem chama, na ordem de travas de `travar_pessoas`.
"""

import logging
import unicodedata
from uuid import UUID

from cryptography.exceptions import InvalidTag
from pydantic import BaseModel

from criarce.banco import Conexao
from criarce.convites.repositorio import travar_de_mentor
from criarce.equipes.nome import abrir_nome
from criarce.erros import Conflito, NaoEncontrado, sem_mensagem
from criarce.jornada.avanco import FaseRegistrada, fases_registradas, ler_conclusoes
from criarce.seguranca.canonico import ESPACOS_JS
from criarce.seguranca.chaves import Chaves

log = logging.getLogger("criarce")


class Mentor(BaseModel):
    id: UUID
    nome: str
    email: str
    ativo: bool
    # Vínculos ativos.
    startups: int


class MentorDaStartup(BaseModel):
    id: UUID
    nome: str


class Startup(BaseModel):
    id: UUID
    nome: str
    pessoas: int
    mentor: MentorDaStartup | None
    vinculoId: UUID | None
    # Só as que o CriarCE conclui.
    fases: list[FaseRegistrada]


# Um nome que não abre não esconde as demais startups.
def _nome(chaves: Chaves, equipe_id: UUID, envelope: bytes) -> str:
    try:
        return abrir_nome(chaves, equipe_id, envelope)
    except (InvalidTag, ValueError) as erro:
        log.error("O nome da startup %s não abre %s", equipe_id, sem_mensagem(erro))
        return "Nome indisponível"


# Sem acentos nem maiúsculas: "Água Viva" vem antes de "Barra Nova".
def _ordem(nome: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", nome) if not unicodedata.combining(c)).casefold()


# O que o mentor alcança, na lista e em cada startup. Os encerramentos já terminam o vínculo; o acesso e a equipe são
# conferidos de novo para que um vínculo que sobrasse não abrisse nada.
_ACOMPANHADAS = """
    from vinculos v join users u on u.id = v.mentor_id join equipes e on e.id = v.equipe_id
    where v.mentor_id = $1 and v.encerrado_em is null
      and u.tipo = 'mentor' and u.acesso_encerrado_em is null and e.encerrada_em is null
"""


# Toda rota do mentor sobre uma startup consulta esta função a cada pedido.
async def ha_vinculo(con: Conexao, mentor_id: UUID, equipe_id: UUID) -> bool:
    ha: bool = await con.fetchval(f"select exists (select {_ACOMPANHADAS} and v.equipe_id = $2)", mentor_id, equipe_id)
    return ha


async def listar_acompanhadas(con: Conexao, chaves: Chaves, mentor_id: UUID) -> list[tuple[UUID, str]]:
    """O id e o nome de cada startup, por nome."""
    linhas = await con.fetch(f"select e.id, e.nome_envelope {_ACOMPANHADAS} order by e.criada_em, e.id", mentor_id)
    startups = [(linha["id"], _nome(chaves, linha["id"], linha["nome_envelope"])) for linha in linhas]
    return sorted(startups, key=lambda startup: _ordem(startup[1]))


async def ler_nome(con: Conexao, chaves: Chaves, equipe_id: UUID) -> str:
    """Não confere o vínculo: quem chama já o conferiu, na mesma transação."""
    return _nome(chaves, equipe_id, await con.fetchval("select nome_envelope from equipes where id = $1", equipe_id))


async def listar_mentores(con: Conexao) -> list[Mentor]:
    """Também os de acesso encerrado."""
    linhas = await con.fetch(
        """
        select id, coalesce(name, email) as nome, email, acesso_encerrado_em is null as ativo,
          (select count(*) from vinculos where mentor_id = users.id and encerrado_em is null) as startups
        from users where tipo = 'mentor' order by lower(coalesce(name, email)), id
        """
    )
    return [Mentor.model_validate(dict(linha)) for linha in linhas]


async def listar_startups(con: Conexao, chaves: Chaves) -> list[Startup]:
    """Só as equipes abertas, por nome."""
    linhas = await con.fetch(
        """
        select e.id, e.nome_envelope, v.id as vinculo_id, u.id as mentor_id, coalesce(u.name, u.email) as mentor,
          (select count(*) from equipe_pessoas where equipe_id = e.id and saida_em is null) as pessoas
        from equipes e left join vinculos v on v.equipe_id = e.id and v.encerrado_em is null
          left join users u on u.id = v.mentor_id
        where e.encerrada_em is null order by e.criada_em, e.id
        """
    )
    conclusoes = await ler_conclusoes(con, [linha["id"] for linha in linhas])
    startups = [
        Startup(
            id=linha["id"],
            nome=_nome(chaves, linha["id"], linha["nome_envelope"]),
            pessoas=linha["pessoas"],
            mentor=MentorDaStartup(id=linha["mentor_id"], nome=linha["mentor"]) if linha["vinculo_id"] else None,
            vinculoId=linha["vinculo_id"],
            fases=fases_registradas(conclusoes.get(linha["id"], {})),
        )
        for linha in linhas
    ]
    return sorted(startups, key=lambda startup: _ordem(startup.nome))


async def vincular(con: Conexao, mentor_id: UUID, equipe_id: UUID, autor: UUID) -> tuple[UUID, bool]:
    """O vínculo ativo do par, e se ele nasceu agora."""
    equipe = await con.fetchrow("select encerrada_em from equipes where id = $1 for update", equipe_id)
    if not equipe:
        raise NaoEncontrado("Startup não encontrada.")
    mentor = await con.fetchrow(
        "select acesso_encerrado_em from users where id = $1 and tipo = 'mentor' for update", mentor_id
    )
    if not mentor:
        raise NaoEncontrado("Mentor não encontrado.")
    if equipe["encerrada_em"]:
        raise Conflito("equipe_encerrada", "Esta equipe foi desfeita.")
    atual = await con.fetchrow(
        "select id, mentor_id from vinculos where equipe_id = $1 and encerrado_em is null", equipe_id
    )
    if atual and atual["mentor_id"] == mentor_id:
        return atual["id"], False
    if atual:
        raise Conflito("ja_tem_mentor", "Esta startup já tem mentor. Encerre o vínculo atual antes de criar outro.")
    if mentor["acesso_encerrado_em"]:
        raise Conflito("mentor_sem_acesso", "O acesso deste mentor foi encerrado. Escolha outro.")
    novo: UUID = await con.fetchval(
        "insert into vinculos (mentor_id, equipe_id, criado_por) values ($1, $2, $3) returning id",
        mentor_id,
        equipe_id,
        autor,
    )
    return novo, True


async def encerrar(con: Conexao, vinculo_id: UUID, autor: UUID) -> bool:
    """Se foi este pedido que o encerrou: a repetição não muda nada."""
    if await con.fetchval(
        "update vinculos set encerrado_em = clock_timestamp(), encerrado_por = $2"
        " where id = $1 and encerrado_em is null returning true",
        vinculo_id,
        autor,
    ):
        return True
    if not await con.fetchval("select true from vinculos where id = $1", vinculo_id):
        raise NaoEncontrado("Vínculo não encontrado.")
    return False


async def encerrar_acesso(con: Conexao, mentor_id: UUID, autor: UUID) -> bool:
    """Termina as sessões, os vínculos e o convite em aberto. A repetição não muda nada, nem um convite posterior."""
    email: str | None = await con.fetchval("select email from users where id = $1 and tipo = 'mentor'", mentor_id)
    if not email:
        raise NaoEncontrado("Mentor não encontrado.")
    convites = await travar_de_mentor(con, email.strip(ESPACOS_JS).lower())
    mentor = await con.fetchrow("select email, acesso_encerrado_em from users where id = $1 for update", mentor_id)
    assert mentor
    if mentor["acesso_encerrado_em"]:
        return False
    # O login com Google pode trocar o e-mail, e os convites travados seriam os do antigo.
    if mentor["email"] != email:
        raise Conflito("email_mudou", "O e-mail desta conta acabou de mudar. Tente novamente.")
    await con.execute(
        "update users set acesso_encerrado_em = clock_timestamp(), updated_at = clock_timestamp() where id = $1",
        mentor_id,
    )
    await con.execute(
        "update sessoes set encerrada_em = clock_timestamp() where user_id = $1 and encerrada_em is null", mentor_id
    )
    await con.execute("update convites set cancelado_em = clock_timestamp() where id = any($1)", convites)
    await con.execute(
        "update vinculos set encerrado_em = clock_timestamp(), encerrado_por = $2"
        " where mentor_id = $1 and encerrado_em is null",
        mentor_id,
        autor,
    )
    return True
