"use client"

import { CampoValor } from "@/components/shared/CampoValor"
import { EditableTable, type ColunaTabela } from "@/components/shared/EditableTable"
import { Valor } from "@/components/ui/tabela"
import { CampoEstagio } from "@/features/financeiro/components/CampoEstagio"
import { formatarData, formatarMoeda, formatarPercentual } from "@/lib/formatters"
import { usePlanStore } from "@/stores/usePlanStore"

const MESES = Array.from({ length: 12 }, (_, i) => ({ id: `mes-${i}` }))

/** Um ano da sazonalidade: variação do custo fixo, estágio e índice por mês, e o resultado calculado pelo motor. */
export function AnoSazonal({ ano }: { ano: number }) {
  const meses = usePlanStore((s) => s.resultado?.sazonalidade.anos[ano])
  const base = `sazonalidade.anos.${ano}`
  const colunas: readonly ColunaTabela[] = [
    { chave: "data", rotulo: "Mês", tipo: "leitura", alinharDireita: false, valor: (m) => (meses ? formatarData(meses[m].data) : "") },
    {
      chave: "estagio",
      rotulo: "Estágio",
      tipo: "personalizado",
      caminho: (m) => `${base}.estagio.${m}`,
      celula: (caminho, rotulo, tabIndex) => <CampoEstagio caminho={caminho} rotulo={rotulo} tabIndex={tabIndex} />,
    },
    { chave: "indice", rotulo: "Índice", tipo: "decimal", caminho: (m) => `${base}.indice.${m}` },
    { chave: "receita", rotulo: "Receita", tipo: "leitura", valor: (m) => formatarMoeda(meses?.[m].receita ?? 0) },
    { chave: "resultado", rotulo: "Resultado líquido", tipo: "leitura", valor: (m) => <Valor>{formatarMoeda(meses?.[m].resultadoLiquido ?? 0)}</Valor> },
    { chave: "lucratividade", rotulo: "Lucratividade", tipo: "leitura", valor: (m) => <Valor>{formatarPercentual(meses?.[m].lucratividade ?? null)}</Valor> },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-sm">
        <CampoValor
          nome={`${base}.variacaoCustoFixo`}
          rotulo={`Variação do custo fixo, Ano ${ano + 1}`}
          ajuda="Reajuste dos custos fixos em relação ao Ano 1. Use valor negativo para redução."
          tipo="percentual"
        />
      </div>
      <EditableTable
        nome={base}
        rotuloTabela={`Meses do Ano ${ano + 1}`}
        colunas={colunas}
        linhas={{ fields: MESES }}
        nomeLinha="Mês"
        rodape={[{ rotulo: "Acumulado no ano", valor: meses?.[11].acumulado ?? 0 }]}
      />
    </div>
  )
}
