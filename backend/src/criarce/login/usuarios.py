"""Usuários e vínculos com o Google."""

from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from criarce.banco import Pool, conexao
from criarce.login.sessoes import Tipo

_PROVEDOR = "google"


@dataclass(frozen=True)
class LoginGoogle:
    sub: str
    email: str
    nome: str | None
    avatar_url: str | None


class ContaEmConflito(Exception):
    def __init__(self) -> None:
        super().__init__("Este e-mail já está vinculado a outra conta Google.")


async def tipo_do_usuario(pool: Pool, usuario_id: UUID) -> Tipo:
    async with conexao(pool) as con:
        tipo: Tipo = await con.fetchval("select tipo from users where id = $1", usuario_id)
    return tipo


# Quem chama já conferiu o código enviado ao e-mail, o que prova a posse dele.
async def gravar_login_email(pool: Pool, email: str) -> UUID:
    async with conexao(pool) as con:
        id_: UUID = await con.fetchval(
            """
            insert into users (email, email_verified, updated_at) values ($1, true, $2)
            on conflict (email) do update set email_verified = true, updated_at = excluded.updated_at
            returning id
            """,
            email,
            datetime.now(UTC),
        )
    return id_


# Quem chama já recusou e-mail não verificado pelo Google. O nome que o mentor confirmou no aceite permanece.
async def gravar_login_google(pool: Pool, login: LoginGoogle) -> UUID:
    email = login.email.lower()
    agora = datetime.now(UTC)

    async with conexao(pool) as con, con.transaction():
        candidato = await con.fetchval(
            "select user_id from oauth_accounts where provider = $1 and provider_account_id = $2", _PROVEDOR, login.sub
        )
        # `users` é sempre travada antes de `oauth_accounts`: a mesma ordem nos dois caminhos evita deadlock.
        if candidato:
            # O e-mail da conta Google pode mudar: acompanha, a menos que o novo já seja de outro usuário.
            outro_dono = await con.fetchval("select id from users where email = $1 and id <> $2", email, candidato)
            await con.execute(
                "update users set name = case when tipo = 'startup' then $2 else name end, avatar_url = $3,"
                " updated_at = $4, email = coalesce($5, email) where id = $1",
                candidato,
                login.nome,
                login.avatar_url,
                agora,
                None if outro_dono else email,
            )
        else:
            # Upsert em vez de consultar e inserir: no primeiro login simultâneo, a segunda transação
            # espera a primeira e recebe a linha dela.
            candidato = await con.fetchval(
                """
                insert into users (email, email_verified, name, avatar_url, updated_at) values ($1, true, $2, $3, $4)
                on conflict (email) do update
                set name = case when users.tipo = 'startup' then excluded.name else users.name end,
                  avatar_url = excluded.avatar_url, updated_at = excluded.updated_at
                where users.email_verified = true
                returning id
                """,
                email,
                login.nome,
                login.avatar_url,
                agora,
            )
            # Usuário existente com e-mail não verificado não é assumido (proteção contra account takeover).
            if not candidato:
                raise ContaEmConflito
            # Com a linha travada, outro `sub` já vinculado significa outra conta Google: o erro desfaz tudo.
            vinculados = await con.fetch(
                "select provider_account_id from oauth_accounts where user_id = $1 and provider = $2",
                candidato,
                _PROVEDOR,
            )
            if any(vinculado["provider_account_id"] != login.sub for vinculado in vinculados):
                raise ContaEmConflito

        # O dono é o que ficou gravado no vínculo, que pode ter sido criado por outra transação.
        dono: UUID = await con.fetchval(
            """
            insert into oauth_accounts (user_id, provider, provider_account_id) values ($1, $2, $3)
            on conflict (provider, provider_account_id) do update set updated_at = $4
            returning user_id
            """,
            candidato,
            _PROVEDOR,
            login.sub,
            agora,
        )
    return dono
