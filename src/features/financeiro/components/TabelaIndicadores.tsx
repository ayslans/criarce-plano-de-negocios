import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { ResultadoIndicadores } from "@/engine"
import { exibirPayback } from "@/features/financeiro/components/KpisPlano"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { formatarMoeda, formatarPercentual } from "@/lib/formatters"
import { cn } from "@/lib/utils"

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })

const dias = (v: number | null) => (v === null ? "n/d" : `${numero.format(v)} dias`)
const tir = (v: number | null) => (v === null ? "Inferior a zero" : formatarPercentual(v))

type Linha = { rotulo: string; valor: string }

const linhasDe = ({ pontoEquilibrio: pe, ...i }: ResultadoIndicadores): Linha[] => [
  { rotulo: "Valor presente líquido (VPL)", valor: formatarMoeda(i.vpl) },
  { rotulo: "Taxa interna de retorno (TIR)", valor: tir(i.tir) },
  { rotulo: "Ponto de equilíbrio operacional, mensal", valor: formatarMoeda(pe.operacionalMensal) },
  { rotulo: "Ponto de equilíbrio operacional, diário", valor: formatarMoeda(pe.operacionalDiario) },
  { rotulo: "Ponto de equilíbrio financeiro, mensal", valor: formatarMoeda(pe.financeiroMensal) },
  { rotulo: "Ponto de equilíbrio financeiro, diário", valor: formatarMoeda(pe.financeiroDiario) },
  { rotulo: "Ponto de equilíbrio econômico, mensal", valor: formatarMoeda(pe.economicoMensal) },
  { rotulo: "Ponto de equilíbrio econômico, diário", valor: formatarMoeda(pe.economicoDiario) },
  { rotulo: "Lucratividade média", valor: formatarPercentual(i.lucratividadeMedia) },
  { rotulo: "Rentabilidade média", valor: formatarPercentual(i.rentabilidadeMedia) },
  { rotulo: "Rentabilidade em 60 meses", valor: formatarPercentual(i.rentabilidade60Meses) },
  { rotulo: "Grau de endividamento", valor: formatarPercentual(i.grauEndividamento) },
  { rotulo: "Capital de giro pelo ciclo financeiro", valor: formatarMoeda(i.cicloFinanceiro) },
  { rotulo: "Rotação do estoque", valor: dias(i.rotacaoEstoque) },
  { rotulo: "Payback operacional", valor: exibirPayback(i.paybackOperacional) },
  { rotulo: "Payback final", valor: exibirPayback(i.paybackFinal) },
]

const Valor = ({ texto, negativo }: { texto: string; negativo: boolean }) => (
  <td className={cn("px-3 py-2 text-right tabular-nums", negativo ? "text-negativo" : "text-texto")}>{texto}</td>
)

type LinhaRealizacao = { rotulo: string; valor: (r: ResultadoIndicadores["realizacao"][number]) => number | null; percentual?: boolean }

const LINHAS_REALIZACAO: readonly LinhaRealizacao[] = [
  { rotulo: "Receita", valor: (r) => r.receita },
  { rotulo: "Custo variável", valor: (r) => r.custoVariavel },
  { rotulo: "Custo fixo", valor: (r) => r.custoFixo },
  { rotulo: "Custo total", valor: (r) => r.custoTotal },
  { rotulo: "Resultado operacional", valor: (r) => r.resultadoOperacional },
  { rotulo: "Investimentos", valor: (r) => r.investimentos },
  { rotulo: "Resultado", valor: (r) => r.resultado },
  { rotulo: "Lucratividade", valor: (r) => r.lucratividade, percentual: true },
  { rotulo: "Rentabilidade", valor: (r) => r.rentabilidade, percentual: true },
]

/** Indicadores do motor e a tabela "Realização do previsto"; valores indefinidos aparecem como n/d. */
export function TabelaIndicadores({ indicadores }: { indicadores: ResultadoIndicadores }) {
  return (
    <>
      <CartaoSecao
        titulo="Indicadores de viabilidade"
        descricao="Retorno, ponto de equilíbrio e estrutura de capital calculados pelo motor."
        orientacao={ORIENTACOES_FINANCEIRO.indicadores}
      >
        <div className="tabela-coluna-fixa overflow-x-auto">
          <table aria-label="Indicadores de viabilidade" className="w-full text-sm">
            <thead>
              <tr className="text-left text-texto-suave">
                <th scope="col" className="py-2 pl-3 font-medium">Indicador</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Valor</th>
              </tr>
            </thead>
            <tbody>
              {linhasDe(indicadores).map(({ rotulo, valor }) => (
                <tr key={rotulo} className="border-t border-borda/40">
                  <th scope="row" className="py-2 pl-3 text-left font-medium">{rotulo}</th>
                  <Valor texto={valor} negativo={valor.startsWith("-")} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CartaoSecao>
      <CartaoSecao
        titulo="Realização do previsto"
        descricao="Resultado mensal se a receita realizada for uma fração da prevista."
        orientacao={ORIENTACOES_FINANCEIRO.realizacao}
      >
        <div className="tabela-coluna-fixa overflow-x-auto">
          <table aria-label="Realização do previsto" className="w-full text-sm">
            <thead>
              <tr className="text-left text-texto-suave">
                <th scope="col" className="py-2 pl-3 font-medium">Item</th>
                {indicadores.realizacao.map((r) => (
                  <th key={r.fator} scope="col" className="px-3 py-2 text-right font-medium">{formatarPercentual(r.fator, 0)} do previsto</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {LINHAS_REALIZACAO.map(({ rotulo, valor, percentual }) => (
                <tr key={rotulo} className="border-t border-borda/40">
                  <th scope="row" className="py-2 pl-3 text-left font-medium">{rotulo}</th>
                  {indicadores.realizacao.map((r) => {
                    const v = valor(r)
                    return <Valor key={r.fator} texto={percentual ? formatarPercentual(v) : formatarMoeda(v)} negativo={(v ?? 0) < 0} />
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CartaoSecao>
    </>
  )
}