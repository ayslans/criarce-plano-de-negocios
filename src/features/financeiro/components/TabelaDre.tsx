"use client"

import { CaretRight } from "@phosphor-icons/react"
import { Fragment, useState } from "react"
import type { LinhaDre } from "@/engine"
import { formatarMoeda, formatarPercentual } from "@/lib/formatters"
import { cn } from "@/lib/utils"

const corDoValor = (valor: number) => (valor < 0 ? "text-negativo" : "text-texto")

function Linha({ linha, nivel }: { linha: LinhaDre; nivel: 0 | 1 }) {
  const [aberta, setAberta] = useState(false)
  const filhos = linha.filhos ?? []
  const recuo = nivel === 1 ? "pl-10" : "pl-3"
  return (
    <Fragment>
      <tr className={cn("border-t border-borda/40", nivel === 0 && "bg-superficie-elevada font-semibold")}>
        <th scope="row" className={cn("py-2 pr-3 text-left", recuo, nivel === 1 && "font-normal text-texto-suave")}>
          {filhos.length === 0 ? (
            linha.rotulo
          ) : (
            <button
              type="button"
              aria-expanded={aberta}
              onClick={() => setAberta((v) => !v)}
              className="flex w-full items-center gap-2 rounded text-left font-semibold"
            >
              <CaretRight
                size={16}
                weight="bold"
                aria-hidden
                className={cn("shrink-0 transition-transform duration-150 motion-reduce:transition-none", aberta && "rotate-90")}
              />
              {linha.rotulo}
            </button>
          )}
        </th>
        <td className={cn("px-3 py-2 text-right tabular-nums", corDoValor(linha.valor))}>{formatarMoeda(linha.valor)}</td>
        <td className="px-3 py-2 text-right tabular-nums text-texto-suave">{formatarPercentual(linha.percentual)}</td>
      </tr>
      {aberta && filhos.map((filho) => <Linha key={filho.id} linha={filho} nivel={1} />)}
    </Fragment>
  )
}

/** DRE mensal do motor; as linhas com detalhe começam recolhidas. */
export function TabelaDre({ linhas }: { linhas: readonly LinhaDre[] }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="DRE mensal" className="w-full text-sm">
        <thead>
          <tr className="text-left text-texto-suave">
            <th scope="col" className="py-2 pl-3 font-medium">Descrição</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Valor mensal</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">% da receita</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <Linha key={linha.id} linha={linha} nivel={0} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
