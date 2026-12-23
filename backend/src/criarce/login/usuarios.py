"""Usuários e vínculos com o Google."""

from dataclasses import dataclass, field
from datetime import UTC, datetime
from uuid import UUID

from criarce.banco import Pool, conexao
from criarce.login.cripto import cifrar

_PROVEDOR = "google"


@dataclass(frozen=True)
class LoginGoogle:
    sub: str
    email: str
    nome: str | None
    avatar_url: str | None
    access_token: str = field(repr=False)
    refresh_token: str | None = field(repr=False)
    expira_em: datetime
    escopo: str


class ContaEmConflito(Exception):
    def __init__(self) -> None:
        super().__init__("Este e-mail já está vinculado a outra conta Google.")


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


# Quem chama já recusou e-mail não verificado pelo Google.
async def gravar_login_google(pool: Pool, login: LoginGoogle, chave: bytes) -> UUID:
    email = login.email.lower()
    agora = datetime.now(UTC)
    acesso = cifrar(login.access_token, chave)
    renovacao = cifrar(login.refresh_token, chave) if login.refresh_token else None

    async with conexao(pool) as con, con.transaction():
        candidato = await con.fetchval(
            "select user_id from oauth_accounts where provider = $1 and provider_account_id = $2", _PROVEDOR, login.sub
        )
        # `users` é sempre travada antes de `oauth_accounts`: a mesma ordem nos dois caminhos evita deadlock.
        if candidato:
            # O e-mail da conta Google pode mudar: acompanha, a menos que o novo já seja de outro usuário.
            outro_dono = await con.fetchval("select id from users where email = $1 and id <> $2", email, candidato)
            await con.execute(
                "update users set name = $2, avatar_url = $3, updated_at = $4, email = coalesce($5, email) where id = $1",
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
                set name = excluded.name, avatar_url = excluded.avatar_url, updated_at = excluded.updated_at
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
        # O Google nem sempre devolve refresh token: o que já existe não é apagado.
        dono: UUID = await con.fetchval(
            """
            insert into oauth_accounts (user_id, provider, provider_account_id, access_token_encrypted,
              refresh_token_encrypted, token_expires_at, scope)
            values ($1, $2, $3, $4, $5, $6, $7)
            on conflict (provider, provider_account_id) do update
            set access_token_encrypted = excluded.access_token_encrypted,
              refresh_token_encrypted = coalesce(excluded.refresh_token_encrypted, oauth_accounts.refresh_token_encrypted),
              token_expires_at = excluded.token_expires_at, scope = excluded.scope, updated_at = $8
            returning user_id
            """,
            candidato,
            _PROVEDOR,
            login.sub,
            acesso,
            renovacao,
            login.expira_em,
            login.escopo,
            agora,
        )
    return dono
