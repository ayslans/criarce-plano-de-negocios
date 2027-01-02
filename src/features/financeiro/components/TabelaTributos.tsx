"use client"

import { Fragment } from "react"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { estiloCabecalho, Valor } from "@/components/ui/tabela"
import { formatarMoeda, formatarPercentual } from "@/lib/formatters"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { cn } from "@/lib/utils"
import type { Tributos } from "@/engine"
import { usePlanStore } from "@/stores/usePlanStore"

type Coluna = keyof Pick<Tributos, "mei" | "simples" | "presumido" | "real">
type Calculada = Extract<Tributos[Coluna], { vetado: false }>

const COLUNAS: readonly { chave: Coluna; rotulo: string; tipo: "MEI" | "SIMPLES" | "PRESUMIDO" | "REAL" }[] = [
  { chave: "mei", rotulo: "MEI", tipo: "MEI" },
  { chave: "simples", rotulo: "Simples Nacional", tipo: "SIMPLES" },
  { chave: "presumido", rotulo: "Lucro Presumido", tipo: "PRESUMIDO" },
  { chave: "real", rotulo: "Lucro Real", tipo: "REAL" },
]

type Linha = { rotulo: string; valor: (c: Calculada) => number | null; formato?: "percentual"; destaque?: boolean }

const LINHAS: readonly Linha[] = [
  { rotulo: "IRPJ (no MEI e no Simples, o valor do DAS)", valor: (c) => c.ir },
  { rotulo: "CSLL", valor: (c) => c.csll },
  { rotulo: "COFINS", valor: (c) => c.cofins },
  { rotulo: "PIS", valor: (c) => c.pis },
  { rotulo: "IPI", valor: (c) => c.ipi },
  { rotulo: "ICMS", valor: (c) => c.icms },
  { rotulo: "ISS", valor: (c) => c.iss },
  { rotulo: "Total de impostos", valor: (c) => c.totalImpostos, destaque: true },
  { rotulo: "Impostos sobre o faturamento", valor: (c) => c.percentual, formato: "percentual" },
  { rotulo: "INSS patronal", valor: (c) => c.encargos.inss },
  { rotulo: "SESI", valor: (c) => c.encargos.sesi },
  { rotulo: "SENAI", valor: (c) => c.encargos.senai },
  { rotulo: "SEBRAE", valor: (c) => c.encargos.sebrae },
  { rotulo: "INCRA", valor: (c) => c.encargos.incra },
  { rotulo: "FGTS", valor: (c) => c.encargos.fgts },
  { rotulo: "Seguro de acidente de trabalho", valor: (c) => c.encargos.acidente },
  { rotulo: "Salário-educação", valor: (c) => c.encargos.salarioEducacao },
  { rotulo: "Total de encargos", valor: (c) => c.encargos.total, destaque: true },
  { rotulo: "Total geral", valor: (c) => c.totalGeral, destaque: true },
]

/** Nome do regime ao lado do valor, só na leitura em blocos; o leitor de tela já anuncia o cabeçalho. */
const RotuloRegime = ({ coluna, escolhido }: { coluna: (typeof COLUNAS)[number]; escolhido: boolean }) => (
  <span aria-hidden="true" className="tabela-rotulo">
    {coluna.rotulo}
    {escolhido && <span className="block text-xs font-medium text-link">Regime escolhido</span>}
  </span>
)

/** Simulador tributário: as quatro colunas de `calcularTributos`; regime vetado mostra o motivo no lugar dos valores. */
export function TabelaTributos() {
  const tributos = usePlanStore((s) => s.resultado?.tributos)
  const tipo = usePlanStore((s) => s.plano?.financeiro.regimeTributario.tipo)
  if (!tributos) return null

  return (
    <CartaoSecao
      titulo="Comparação dos regimes"
      orientacao={ORIENTACOES_FINANCEIRO.comparacaoRegimes}
      descricao="Impostos e encargos mensais em cada regime, com o faturamento e a equipe informados. O regime escolhido aparece destacado."
    >
      <div className="tabela-caixa">
        <table role="table" aria-label="Comparação dos regimes" className="tabela-leitura tabela-empilha w-full border-separate border-spacing-0 text-sm tabular-nums">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader" className={cn(estiloCabecalho, "px-2 py-2 text-left")}>
                Item
              </th>
              {COLUNAS.map((c) => (
                <th key={c.chave} scope="col" role="columnheader" className={cn(estiloCabecalho, "px-2 py-2 text-right", c.tipo === tipo && "bg-superficie")}>
                  {c.rotulo}
                  {c.tipo === tipo && <span className="block text-xs font-medium text-link">Regime escolhido</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {LINHAS.map((linha, i) => (
              <tr key={linha.rotulo} role="row">
                <th scope="row" role="rowheader" className={cn("border-b border-borda px-2 py-1.5 text-left font-medium text-texto-suave", linha.destaque && "text-texto")}>
                  {linha.rotulo}
                </th>
                {COLUNAS.map((c) => {
                  const dados = tributos[c.chave]
                  if (dados.vetado) {
                    return i === 0 ? (
                      <td key={c.chave} role="cell" rowSpan={LINHAS.length} className="border-b border-borda px-3 py-2 text-left align-top text-negativo">
                        <RotuloRegime coluna={c} escolhido={c.tipo === tipo} />
                        <span>
                          <span className="font-semibold">Regime vetado.</span> {dados.motivo}
                        </span>
                      </td>
                    ) : (
                      <Fragment key={c.chave} />
                    )
                  }
                  const valor = linha.valor(dados)
                  return (
                    <td key={c.chave} role="cell" className={cn("border-b border-borda px-2 py-1.5 text-right whitespace-nowrap text-texto", linha.destaque && "font-semibold", c.tipo === tipo && "bg-superficie")}>
                      <RotuloRegime coluna={c} escolhido={c.tipo === tipo} />
                      <Valor>{linha.formato === "percentual" ? formatarPercentual(valor) : formatarMoeda(valor)}</Valor>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CartaoSecao>
  )
}
