"""Grava `vetores/python.json`, que o TypeScript abre. Os valores são aleatórios: rode uma vez e versione.

Uso, em `backend`: `uv run python tests/gerar_vetores.py`.
"""

import asyncio
import base64
import json
import unicodedata
from pathlib import Path

from criarce.login.cripto import cifrar
from criarce.login.senhas_hash import hash_senha
from criarce.seguranca.envelope import selar, selar_json

VETORES = Path(__file__).parent / "vetores"


def gerar() -> None:
    typescript = json.loads((VETORES / "typescript.json").read_text(encoding="utf-8"))
    chave = bytes.fromhex(typescript["chaves"]["cifra"])
    texto = "Orçamento à vista 🌵"
    plano = typescript["envelopeJson"]["valor"]
    # Acento decomposto: o Python e o TypeScript precisam normalizar do mesmo jeito.
    senha = unicodedata.normalize("NFD", " Sênha ﬁrme, ação 🔑 ")

    def em_base64(dados: bytes) -> str:
        return base64.b64encode(dados).decode()

    vetores = {
        "envelope": {
            "contexto": "nota|ção",
            "texto": texto,
            "selado": em_base64(selar(texto.encode(), chave, "nota|ção")),
        },
        "envelopeJson": {
            "contexto": "plano|1",
            "valor": plano,
            "selado": em_base64(selar_json(plano, chave, "plano|1")),
        },
        "tokenCifrado": {"texto": texto, "selado": cifrar(texto, chave)},
        "senha": {"senha": senha, "selado": asyncio.run(hash_senha(senha))},
    }
    saida = json.dumps(vetores, ensure_ascii=False, indent=2) + "\n"
    (VETORES / "python.json").write_text(saida, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    gerar()
