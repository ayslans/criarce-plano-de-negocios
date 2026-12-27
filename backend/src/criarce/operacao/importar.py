"""Importação dos planos salvos em arquivos `.json`."""

import errno
import os
from collections.abc import Iterable
from pathlib import Path
from uuid import UUID

from criarce.banco import Pool
from criarce.erros import ErroOperacional
from criarce.operacao.copiar import Obter, Resultado, Situacao, copiar, copiar_cada, na_conta_do_sistema
from criarce.planos.schema import Plano, id_valido, ler_json
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import conferir_chave_mestra


# Ids de todos os planos .json do diretório, inclusive os corrompidos.
# Diretório ausente ou ilegível lança: contagem zero não pode passar por importação bem-sucedida.
def ids_do_diretorio(diretorio: str) -> list[str]:
    try:
        return [nome.removesuffix(".json") for nome in os.listdir(diretorio) if nome.endswith(".json")]
    except OSError as erro:
        causa = errno.errorcode.get(erro.errno or 0)
        raise ErroOperacional(
            f"Diretório de planos não encontrado ou ilegível: {diretorio} ({causa}). "
            "Defina PLANS_DIR com a pasta dos planos .json (padrão: data/plans)."
        ) from erro


def ler_arquivo(diretorio: str, plano_id: str) -> Plano | None:
    if not id_valido(plano_id):
        return None
    try:
        return Plano.model_validate(ler_json(Path(diretorio, f"{plano_id}.json").read_bytes()))
    except FileNotFoundError:
        return None


# Idempotente: insere o que falta, atualiza só se a origem for mais nova (comparando instantes), ignora o resto.
async def importar_planos(
    pool: Pool, chaves: Chaves, ids: Iterable[str], obter: Obter, usuario_id: UUID | None = None
) -> Resultado:
    await conferir_chave_mestra(pool, chaves)

    async def gravar(plano: Plano) -> Situacao | None:
        return await na_conta_do_sistema(
            pool, chaves, usuario_id, "importacao", lambda conta: copiar(pool, conta, chaves, plano, "importar")
        )

    return await copiar_cada(ids, obter, gravar)
