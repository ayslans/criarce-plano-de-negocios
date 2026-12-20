import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { Cenario, Cenarios as ResultadoCenarios } from "@/engine"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { formatarMoeda } from "@/lib/formatters"
import { cn } from "@/lib/utils"

const ROTULOS: Record<keyof ResultadoCenarios, string> = {
  acrescimoPreco: "Acréscimo de preço",
  acrescimoVendas: "Acréscimo de vendas",
  reducaoCustoMercadoria: "Redução do custo da mercadoria",
  reducaoCustoFixo: "Redução do custo fixo",
  descontos: "Descontos",
}

const Valor = ({ valor }: { valor: number }) => (
  <td className={cn("px-3 py-2 text-right tabular-nums", valor < 0 ? "text-negativo" : "text-texto")}>{formatarMoeda(valor)}</td>
)

export function Cenarios({ cenarios }: { cenarios: ResultadoCenarios }) {
  const chaves = Object.keys(ROTULOS) as (keyof ResultadoCenarios)[]
  return (
    <CartaoSecao
      titulo="Simulação de cenários"
      descricao="Efeito mensal de cada hipótese sobre o resultado, com os parâmetros definidos em Parâmetros dos indicadores, na tela DRE e indicadores."
      orientacao={ORIENTACOES_FINANCEIRO.cenarios}
    >
      <div className="tabela-coluna-fixa overflow-x-auto">
        <table aria-label="Simulação de cenários" className="w-full text-sm">
          <thead>
            <tr className="text-left text-texto-suave">
              <th scope="col" className="py-2 pl-3 font-medium">Cenário</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Receita</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Resultado operacional</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Resultado final</th>
            </tr>
          </thead>
          <tbody>
            {chaves.map((chave) => {
              const cenario: Cenario = cenarios[chave]
              return (
                <tr key={chave} className="border-t border-borda/40">
                  <th scope="row" className="py-2 pl-3 text-left font-medium">{ROTULOS[chave]}</th>
                  <Valor valor={cenario.receita} />
                  <Valor valor={cenario.resultadoOperacional} />
                  <Valor valor={cenario.resultadoFinal} />
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </CartaoSecao>
  )
}
