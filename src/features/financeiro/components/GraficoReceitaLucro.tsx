"use client"

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { ResultadoPlano } from "@/engine"
import { formatarMoeda } from "@/lib/formatters"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { type PontoAnual, TabelaGraficoAnual } from "./TabelaGraficoAnual"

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
    <li className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm bg-serie-receita" />Receita</li>
    <li className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm bg-positivo" />Lucro líquido</li>
  </ul>
)

export function GraficoReceitaLucro({ resultado }: { resultado: ResultadoPlano }) {
  const dados = dadosAnuais(resultado)
  return (
    <CartaoSecao
      titulo="Receita e lucro nos 5 anos"
      descricao="Totais anuais da projeção de sazonalidade. Lucro negativo aparece em vermelho."
      orientacao={ORIENTACOES_FINANCEIRO.graficoReceitaLucro}
    >
      <Legenda />
      <div aria-hidden className="h-72 w-full text-texto-suave">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} barGap={2}>
            <CartesianGrid vertical={false} stroke="var(--borda)" strokeOpacity={0.3} />
            <XAxis dataKey="ano" tick={{ fill: "var(--texto-suave)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--borda)" }} />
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
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TabelaGraficoAnual dados={dados} />
    </CartaoSecao>
  )
}
