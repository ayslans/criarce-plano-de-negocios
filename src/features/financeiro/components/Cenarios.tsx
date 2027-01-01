import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { Tabela } from "@/components/ui/tabela"
import type { Cenarios as ResultadoCenarios } from "@/engine"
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

const COLUNAS = [
  { titulo: "Cenário" },
  { titulo: "Receita", numero: true },
  { titulo: "Resultado operacional", numero: true },
  { titulo: "Resultado final", numero: true },
] as const

const exibir = (valor: number) => <span className={cn(valor < 0 && "text-negativo")}>{formatarMoeda(valor)}</span>

export function Cenarios({ cenarios }: { cenarios: ResultadoCenarios }) {
  const chaves = Object.keys(ROTULOS) as (keyof ResultadoCenarios)[]
  return (
    <CartaoSecao
      titulo="Simulação de cenários"
      descricao="Efeito mensal de cada hipótese sobre o resultado, com os parâmetros definidos em Parâmetros dos indicadores, na tela DRE e indicadores."
      orientacao={ORIENTACOES_FINANCEIRO.cenarios}
    >
      <Tabela
        nome="Simulação de cenários"
        colunas={COLUNAS}
        linhas={chaves.map((chave) => {
          const { receita, resultadoOperacional, resultadoFinal } = cenarios[chave]
          return { id: chave, celulas: [ROTULOS[chave], exibir(receita), exibir(resultadoOperacional), exibir(resultadoFinal)] }
        })}
      />
    </CartaoSecao>
  )
}
