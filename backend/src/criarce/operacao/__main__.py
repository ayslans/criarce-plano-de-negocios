"""`python -m criarce.operacao migrar`."""

import asyncio
import os
import sys

from criarce.erros import ErroOperacional, descrever
from criarce.operacao.migrar import migrar


async def _migrar() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise ErroOperacional(
            "DATABASE_URL não definida. Exemplo: DATABASE_URL=postgres://... python -m criarce.operacao migrar"
        )
    return f"Chaves conferidas. Migrações aplicadas: {await migrar(url)}."


def main(argumentos: list[str]) -> int:
    if argumentos != ["migrar"]:
        print("Uso: python -m criarce.operacao migrar", file=sys.stderr)
        return 2
    try:
        print(asyncio.run(_migrar()))
    except Exception as erro:  # noqa: BLE001
        print(f"Preparo interrompido: {descrever(erro)}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
