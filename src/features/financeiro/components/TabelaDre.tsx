"use client"

import { CaretRight } from "@phosphor-icons/react"
import { Fragment, useState } from "react"
import type { LinhaDre } from "@/engine"
import { formatarMoeda, formatarPercentual } from "@/lib/formatters"
import { cn } from "@/lib/utils"

const corDoValor = (valor: number) => (valor < 0 ? "text-negativo" : "text-texto")

function Linha({ linha, nivel, expandida }: { linha: LinhaDre; nivel: 0 | 1; expandida: boolean }) {
  const [aberta, setAberta] = useState(false)
  const filhos = linha.filhos ?? []
  // No celular, "Presumido/Real" quebra depois da barra, e não no meio da palavra.
  const rotulo = linha.rotulo.split("/").map((parte, i) => <Fragment key={parte}>{i > 0 && <>/<wbr /></>}{parte}</Fragment>)
  const recuo = nivel === 1 ? "pl-10" : "pl-3"
  return (
    <Fragment>
      <tr className={cn("border-t border-borda/40", nivel === 0 && "bg-superficie-elevada font-semibold")}>
        <th scope="row" className={cn("py-2 pr-3 text-left has-[>button]:py-0", recuo, nivel === 1 && "tabela-filho font-normal text-texto-suave")}>
          {filhos.length === 0 || expandida ? (
            rotulo
          ) : (
            <button
              type="button"
              aria-expanded={aberta}
              onClick={() => setAberta((v) => !v)}
              className="flex min-h-11 w-full items-center gap-2 rounded text-left font-semibold"
            >
              <CaretRight
                size={16}
                weight="bold"
                aria-hidden
                className={cn("shrink-0 transition-transform duration-150 motion-reduce:transition-none", aberta && "rotate-90")}
              />
              <span>{rotulo}</span>
            </button>
          )}
        </th>
        <td className={cn("px-3 py-2 text-right whitespace-nowrap tabular-nums", corDoValor(linha.valor))}>{formatarMoeda(linha.valor)}</td>
        <td className={cn("px-3 py-2 text-right whitespace-nowrap tabular-nums", (linha.percentual ?? 0) < 0 ? "text-negativo" : "text-texto-suave")}>{formatarPercentual(linha.percentual)}</td>
      </tr>
      {(aberta || expandida) && filhos.map((filho) => <Linha key={filho.id} linha={filho} nivel={1} expandida={expandida} />)}
    </Fragment>
  )
}

/** DRE mensal do motor; as linhas com detalhe começam recolhidas, salvo com `expandida` (relatório). */
export function TabelaDre({ linhas, expandida = false }: { linhas: readonly LinhaDre[]; expandida?: boolean }) {
  return (
    <div className="tabela-caixa">
      <table aria-label="DRE mensal" className="tabela-leitura w-full text-sm">
        <thead>
          <tr className="text-left text-texto-suave">
            <th scope="col" className="py-2 pl-3 font-medium">Descrição</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Valor mensal</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">% da receita</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <Linha key={linha.id} linha={linha} nivel={0} expandida={expandida} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
