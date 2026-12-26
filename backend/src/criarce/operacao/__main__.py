"""Os comandos de `python -m criarce.operacao`: `migrar`, `importar`, `vincular`, `administrador`,
`desfazer-equipe` e `testar-precos`."""

import asyncio
import os
import sys
from contextlib import AbstractAsyncContextManager

from criarce.banco import Pool, conexao, criar_pool
from criarce.config import Config
from criarce.erros import ErroOperacional
from criarce.operacao.administrador import definir_administrador
from criarce.operacao.copiar import Resultado, descrever
from criarce.operacao.desfazer_equipe import desfazer_equipe_de
from criarce.operacao.importar import ids_do_diretorio, importar_planos, ler_arquivo
from criarce.operacao.legados import migrar_legados
from criarce.operacao.migrar import migrar
from criarce.operacao.testar_precos import testar_precos
from criarce.operacao.vincular import dono_por_email, vincular_plano
from criarce.planos.schema import Plano
from criarce.portfolio import semear_portfolio
from criarce.seguranca.chaves import dir_chaves, ler_chaves

_COMANDO = "python -m criarce.operacao"
_VINCULAR = "<e-mail> <id do plano>"
_ADMINISTRADOR = "<e-mail> [--retirar]"
_DESFAZER = "<e-mail de qualquer participante>"

# Sem repetir os argumentos: trocados de ordem, o id seria o e-mail.
_RECUSAS = {
    "usuario_inexistente": "Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes do vínculo.",
    "plano_inexistente": "Nenhum plano sem dono com esse id. Ele pode já ter sido vinculado.",
}


# O resultado e se era uma retirada.
_ADMINISTRADO = {
    ("definido", False): "Administrador definido. O acesso vale a partir do próximo pedido da pessoa.",
    ("retirado", True): "Administração retirada e sessões encerradas. A pessoa entra de novo para usar o app.",
    ("sem_mudanca", False): "Nada a fazer: essa pessoa já administra o CriarCE.",
    ("sem_mudanca", True): "Nada a fazer: essa pessoa não administra o CriarCE. Confira o e-mail.",
}
_NAO_ADMINISTRADO = {
    "usuario_inexistente": "Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes.",
    "tem_documentos": (
        "Essa conta já tem documentos ou participa de uma equipe. "
        "Peça à pessoa que entre no app com outro e-mail e repita o comando com ele."
    ),
    "outro_tipo": "Essa conta é de mentor e não muda por este comando. Confira o e-mail ou use outro.",
}


# As duas formas: fora dos containers, o `python -m` só funciona dentro do ambiente do uv.
def _como_rodar(comando: str, argumentos: str = "") -> str:
    npm = f"npm run db:{comando}" + (f" -- {argumentos}" if argumentos else "")
    direto = f"{_COMANDO} {comando} {argumentos}".rstrip()
    return f"`{npm}` (nos containers, `{direto}`)"


def _url(comando: str, argumentos: str = "") -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise ErroOperacional(
            "DATABASE_URL não definida. Defina a variável DATABASE_URL "
            "(exemplo de valor: postgres://usuario:senha@localhost:5432/criarce) "
            f"e rode {_como_rodar(comando, argumentos)}."
        )
    return url


def _pool(url: str) -> AbstractAsyncContextManager[Pool]:
    return criar_pool(Config(url, None, producao=False, chaves_dir=dir_chaves()))


def _mostrar_falhas(resultado: Resultado) -> None:
    for plano_id, motivo in resultado.falhas:
        print(f"Falha no plano {plano_id}: {motivo}", file=sys.stderr)


async def _migrar() -> int:
    url = _url("migrar")
    print(f"Migrações aplicadas: {await migrar(url)}.")
    async with _pool(url) as pool:
        resultado = await migrar_legados(pool, ler_chaves(dir_chaves()))
    print(f"Chaves conferidas. Planos convertidos: {resultado}")
    _mostrar_falhas(resultado)
    # Sem código 1: um plano com defeito não pode impedir o app inteiro de iniciar.
    if resultado.falhas:
        print(
            "Os planos com falha continuam intactos na tabela antiga. "
            f"Depois de corrigir a causa, {_como_rodar('migrar')} tenta de novo.",
            file=sys.stderr,
        )
    return 0


async def _importar(email: str | None = None) -> int:
    async with _pool(_url("importar")) as pool:
        diretorio = os.environ.get("PLANS_DIR", "data/plans")
        ids = ids_do_diretorio(diretorio)
        chaves = ler_chaves(dir_chaves())
        # Sem e-mail, os planos vão para a conta `sem-login`; e-mail vazio é erro, e não ausência.
        dono = None if email is None else await dono_por_email(pool, email)
        if email is not None and not dono:
            raise ErroOperacional(
                "Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes da importação."
            )

        async def obter(plano_id: str) -> Plano | None:
            return ler_arquivo(diretorio, plano_id)

        resultado = await importar_planos(pool, chaves, ids, obter, dono)
        print(f"Migração a partir de {diretorio}: {resultado}")
        _mostrar_falhas(resultado)
        async with conexao(pool) as con:
            print(f"Portfólio da tela de entrada: {await semear_portfolio(con)} startups gravadas.")
    return 1 if resultado.falhas else 0


async def _vincular(email: str = "", plano_id: str = "") -> int:
    if not email or not plano_id:
        raise ErroOperacional(f"Uso: {_como_rodar('vincular', _VINCULAR)}")
    async with _pool(_url("vincular", _VINCULAR)) as pool:
        resultado = await vincular_plano(pool, ler_chaves(dir_chaves()), email, plano_id)
    if resultado != "vinculado":
        raise ErroOperacional(_RECUSAS[resultado])
    print("Plano vinculado.")
    return 0


async def _administrador(email: str = "", opcao: str = "") -> int:
    # Um e-mail começado por `--` é a opção fora de lugar.
    if not email or email.startswith("--") or opcao not in ("", "--retirar"):
        raise ErroOperacional(f"Uso: {_como_rodar('administrador', _ADMINISTRADOR)}")
    retirar = bool(opcao)
    async with _pool(_url("administrador", _ADMINISTRADOR)) as pool:
        resultado = await definir_administrador(pool, ler_chaves(dir_chaves()), email, retirar=retirar)
    if resultado in _NAO_ADMINISTRADO:
        raise ErroOperacional(_NAO_ADMINISTRADO[resultado])
    print(_ADMINISTRADO[resultado, retirar])
    return 0


async def _desfazer_equipe(email: str = "") -> int:
    if not email:
        raise ErroOperacional(f"Uso: {_como_rodar('desfazer-equipe', _DESFAZER)}")
    async with _pool(_url("desfazer-equipe", _DESFAZER)) as pool:
        sem_dono = await desfazer_equipe_de(pool, ler_chaves(dir_chaves()), email)
    print(f"Equipe desfeita. Documentos sem dono presente, entregues à representante: {sem_dono}.")
    return 0


async def _testar_precos() -> int:
    return 1 if await testar_precos() else 0


# O comando, o começo da mensagem de erro e o máximo de argumentos.
_COMANDOS = {
    "migrar": (_migrar, "Preparo interrompido", 0),
    "importar": (_importar, "Importação interrompida", 1),
    "vincular": (_vincular, "Vínculo não concluído", 2),
    "administrador": (_administrador, "Administrador não alterado", 2),
    "desfazer-equipe": (_desfazer_equipe, "Equipe não desfeita", 1),
    "testar-precos": (_testar_precos, "Teste não realizado", 0),
}


def main(argumentos: list[str]) -> int:
    nome, *resto = argumentos or [""]
    comando, falha, maximo = _COMANDOS.get(nome, (None, "", 0))
    if not comando or len(resto) > maximo:
        print(
            f"Uso: npm run db:migrar | db:importar -- [e-mail] | db:vincular -- {_VINCULAR} "
            f"| db:administrador -- {_ADMINISTRADOR} | db:desfazer-equipe -- {_DESFAZER} | testar:precos "
            f"(nos containers, {_COMANDO} migrar | importar [e-mail] | vincular {_VINCULAR} "
            f"| administrador {_ADMINISTRADOR} | desfazer-equipe {_DESFAZER} | testar-precos)",
            file=sys.stderr,
        )
        return 2
    try:
        return asyncio.run(comando(*resto))
    except Exception as erro:  # noqa: BLE001
        print(f"{falha}: {descrever(erro)}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
