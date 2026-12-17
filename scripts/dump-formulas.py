"""Grava um .txt por aba com cada celula nao vazia (A1<TAB>valor-ou-formula) e nomes-definidos.txt.

Uso: python scripts/dump-formulas.py <planilha.xlsx> <pasta-saida>
"""
import os
import sys

import openpyxl
from openpyxl.worksheet.formula import ArrayFormula, DataTableFormula


def texto(valor):
    if isinstance(valor, ArrayFormula):
        return f"{{{valor.text}}}  [matriz {valor.ref}]"
    if isinstance(valor, DataTableFormula):
        return f"[tabela de dados {valor.ref}]"
    return str(valor).replace("\r", "\\r").replace("\n", "\\n").replace("\t", "\\t")


def nome_arquivo(aba):
    return "".join(c if c.isalnum() or c in "-_" else "_" for c in aba) + ".txt"


def main(origem, destino):
    os.makedirs(destino, exist_ok=True)
    wb = openpyxl.load_workbook(origem)
    for ws in wb.worksheets:
        linhas = [f"# aba={ws.title} dims={ws.dimensions} estado={ws.sheet_state}"]
        for row in ws.iter_rows():
            linhas += [f"{c.coordinate}\t{texto(c.value)}" for c in row if c.value is not None]
        for dv in ws.data_validations.dataValidation:
            linhas.append(f"# validacao {dv.sqref} tipo={dv.type} op={dv.operator} f1={dv.formula1} f2={dv.formula2}")
        with open(os.path.join(destino, nome_arquivo(ws.title)), "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(linhas) + "\n")

    nomes = []
    for nome, dn in sorted(wb.defined_names.items()):
        nomes.append(f"{nome}\t{dn.attr_text}")
    for ws in wb.worksheets:
        for nome, dn in sorted(ws.defined_names.items()):
            nomes.append(f"{ws.title}!{nome}\t{dn.attr_text}  [escopo local]")
    with open(os.path.join(destino, "nomes-definidos.txt"), "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(nomes) + "\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
