"""Chave mestra e senha do login do app, como em `preparar.ts`."""

from pathlib import Path

import asyncpg

from criarce.erros import ChaveMestraError, ErroOperacional, sem_mensagem
from criarce.seguranca.chaves import Chaves, criar_segredo, derivar_chaves, impressao_da_chave, ler_mestra

# Enfileira preparos simultâneos sem impedir a leitura pelo app.
_TRAVAR = "lock table security.chave_mestra in share row exclusive mode"


# Quem lê isto acabou de rodar o migrar: a mensagem padrão, que manda rodá-lo, não ajudaria.
def _chave_perdida() -> ChaveMestraError:
    return ChaveMestraError(
        "O banco já usa uma chave mestra, e o arquivo `mestra` está ausente ou é de outro banco. "
        "Restaure o arquivo do backup ou corrija CHAVES_DIR. Uma chave nova não abriria os planos gravados."
    )


# Única função que gera a chave mestra, e só enquanto o banco não tem a impressão de nenhuma.
# O arquivo vem antes da impressão: se o processo cair entre os dois, a próxima execução o aproveita.
async def preparar_chaves(con: "asyncpg.Connection[asyncpg.Record]", diretorio: str | Path) -> Chaves:
    async with con.transaction():
        await con.execute(_TRAVAR)
        gravada: str | None = await con.fetchval("select impressao from security.chave_mestra")
        mestra = ler_mestra(diretorio) if gravada else bytes.fromhex(criar_segredo(diretorio, "mestra"))
        if not mestra:
            raise _chave_perdida()
        chaves = derivar_chaves(mestra)
        impressao = impressao_da_chave(chaves)
        if gravada and gravada != impressao:
            raise _chave_perdida()
        if not gravada:
            await con.execute("insert into security.chave_mestra (impressao) values ($1)", impressao)
        return chaves


async def preparar_login_do_app(con: "asyncpg.Connection[asyncpg.Record]", diretorio: str | Path) -> None:
    senha = criar_segredo(diretorio, "senha-app")
    try:
        async with con.transaction():
            # Dois ALTER ROLE ao mesmo tempo no mesmo papel falham.
            await con.execute(_TRAVAR)
            # O log do servidor guardaria o comando, com a senha, se ele falhasse, demorasse
            # ou se todo comando fosse registrado.
            await con.execute("set local log_statement = 'none'")
            await con.execute("set local log_min_error_statement = 'panic'")
            await con.execute("set local log_min_duration_statement = -1")
            # ALTER ROLE não aceita parâmetro; `criar_segredo` só devolve 64 dígitos hexadecimais, sem nada a escapar.
            await con.execute(f"alter role criarce_app password '{senha}'")
        return
    except Exception as erro:  # noqa: BLE001
        dados = sem_mensagem(erro)
    # Fora do `except`: o erro original, preso como contexto, traz a consulta com a senha.
    raise ErroOperacional(f"Não foi possível definir a senha do login criarce_app: {dados.get('code', dados['name'])}")
