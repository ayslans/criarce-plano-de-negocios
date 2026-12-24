"use client"

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { LinhaDre, ResultadoPlano } from "@/engine"
import { formatarMoeda, formatarPercentual } from "@/lib/formatters"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"

type Grupo = { nome: string; valor: number }

const valorDe = (linhas: LinhaDre[], ...ids: string[]) =>
  linhas.filter((l) => ids.includes(l.id)).reduce((total, l) => total + l.valor, 0)

/** Agrupa os custos mensais do DRE em 5 categorias legíveis. */
const grupos = ({ dre }: ResultadoPlano): Grupo[] => {
  const variaveis = dre.linhas.find((l) => l.id === "custos-variaveis")?.filhos ?? []
  return [
    { nome: "Mercadoria e serviço", valor: valorDe(variaveis, "custo-mercadoria-servico") },
    { nome: "Impostos sobre vendas", valor: valorDe(variaveis, "impostos-federais", "icms", "iss") },
    { nome: "Outros custos variáveis", valor: valorDe(variaveis, "inadimplencia", "comissoes", "cartoes", "outros-cv") },
    { nome: "Custos fixos", valor: dre.custosFixos },
    { nome: "Financiamento", valor: dre.investimentos },
  ]
}

export function GraficoComposicaoCustos({ resultado }: { resultado: ResultadoPlano }) {
  const dados = grupos(resultado)
  const total = dados.reduce((soma, g) => soma + g.valor, 0)
  return (
    <CartaoSecao titulo="Composição dos custos" descricao="Custos mensais por categoria, em reais." orientacao={ORIENTACOES_FINANCEIRO.graficoCustos}>
      <div aria-hidden className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
            <CartesianGrid horizontal={false} stroke="var(--borda)" strokeOpacity={0.3} />
            <XAxis type="number" tickFormatter={(v: number) => formatarMoeda(v)} tick={{ fill: "var(--texto-suave)", fontSize: 12 }} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="nome" width={150} tick={{ fill: "var(--texto)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--borda)" }} />
            <Tooltip
              formatter={(valor) => formatarMoeda(Number(valor))}
              cursor={{ fill: "var(--superficie)", fillOpacity: 0.6 }}
              contentStyle={{ background: "var(--superficie-elevada)", border: "1px solid var(--borda)", borderRadius: 8, color: "var(--texto)" }}
            />
            <Bar dataKey="valor" name="Valor mensal" fill="var(--info)" radius={[0, 4, 4, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only"><table aria-label="Composição dos custos mensais">
        <thead>
          <tr><th scope="col">Categoria</th><th scope="col">Valor mensal</th><th scope="col">Participação</th></tr>
        </thead>
        <tbody>
          {dados.map((g) => (
            <tr key={g.nome}>
              <th scope="row">{g.nome}</th>
              <td>{formatarMoeda(g.valor)}</td>
              <td>{formatarPercentual(total === 0 ? null : g.valor / total)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </CartaoSecao>
  )
}
