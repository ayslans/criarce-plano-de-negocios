"use client"

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { Tabela, Valor } from "@/components/ui/tabela"
import type { ResultadoPlano } from "@/engine"
import { formatarMoeda } from "@/lib/formatters"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"

type PontoAnual = { ano: string; receita: number; lucro: number }

const COLUNAS = [{ titulo: "Ano" }, { titulo: "Receita", numero: true }, { titulo: "Lucro líquido", numero: true }] as const

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 })
const soma = (valores: number[]) => valores.reduce((total, v) => total + v, 0)

const dadosAnuais = ({ sazonalidade }: ResultadoPlano): PontoAnual[] =>
  sazonalidade.anos.map((meses, i) => ({
    ano: `Ano ${i + 1}`,
    receita: soma(meses.map((m) => m.receita)),
    lucro: soma(meses.map((m) => m.resultadoLiquido)),
  }))

const Legenda = () => (
  <ul className="flex gap-4 text-sm text-texto">
    <li className="flex items-center gap-2"><span aria-hidden className="size-4 rounded-sm bg-serie-receita print:size-3" />Receita</li>
    <li className="flex items-center gap-2"><span aria-hidden className="size-4 rounded-sm bg-positivo print:size-3" />Lucro líquido</li>
  </ul>
)

/** Legenda, desenho e tabela equivalente. No papel, o relatório mantém o desenho anterior, sem a tabela à vista. */
export function ReceitaLucroAnual({ dados }: { dados: PontoAnual[] }) {
  return (
    <>
      <Legenda />
      <div aria-hidden className="h-72 w-full text-texto-suave print:[&_.recharts-cartesian-grid_line]:[stroke-opacity:0.3]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} barGap={2}>
            <CartesianGrid vertical={false} stroke="var(--borda)" strokeOpacity={0.45} />
            <XAxis dataKey="ano" tick={{ fill: "var(--texto-suave)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--borda)", className: "hidden print:inline" }} />
            <YAxis tickFormatter={(v: number) => compacto.format(v)} tick={{ fill: "var(--texto-suave)", fontSize: 12 }} tickLine={false} axisLine={false} width={56} />
            <Tooltip
              formatter={(valor) => formatarMoeda(Number(valor))}
              cursor={{ fill: "var(--superficie)", fillOpacity: 0.6 }}
              contentStyle={{ background: "var(--superficie-elevada)", border: "1px solid var(--borda)", borderRadius: 8, color: "var(--texto)" }}
            />
            <Bar dataKey="receita" name="Receita" fill="var(--serie-receita)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
            <Bar dataKey="lucro" name="Lucro líquido" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
              {dados.map((d) => (
                <Cell key={d.ano} fill={d.lucro < 0 ? "var(--negativo)" : "var(--positivo)"} />
              ))}
            </Bar>
            <ReferenceLine y={0} stroke="var(--borda)" className="print:hidden" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="print:sr-only">
        <Tabela
          nome="Receita e lucro líquido por ano"
          nomeVisivel
          colunas={COLUNAS}
          linhas={dados.map(({ ano, receita, lucro }) => ({ id: ano, celulas: [ano, formatarMoeda(receita), <Valor key="lucro">{formatarMoeda(lucro)}</Valor>] }))}
        />
      </div>
    </>
  )
}

export function GraficoReceitaLucro({ resultado }: { resultado: ResultadoPlano }) {
  return (
    <CartaoSecao
      titulo="Receita e lucro nos 5 anos"
      descricao="Totais anuais da projeção de sazonalidade. Lucro negativo aparece em vermelho."
      orientacao={ORIENTACOES_FINANCEIRO.graficoReceitaLucro}
    >
      <ReceitaLucroAnual dados={dadosAnuais(resultado)} />
    </CartaoSecao>
  )
}
