"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { TabelaTotais } from "@/components/shared/TabelaTotais"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { CartaoFinanciamento } from "@/features/financeiro/components/CartaoFinanciamento"
import { TabelaAmortizacao } from "@/features/financeiro/components/TabelaAmortizacao"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import { usePlanStore } from "@/stores/usePlanStore"

const CAMPOS_SIMPLES = [
  { chave: "valor", rotulo: "Valor financiado", tipo: "moeda" },
  { chave: "prazo", rotulo: "Prazo (meses)", tipo: "inteiro" },
  { chave: "juros", rotulo: "Juros ao mês", tipo: "percentual" },
  { chave: "tarifas", rotulo: "Tarifas", tipo: "moeda" },
] as const

const CAMPOS_PRINCIPAL = [
  CAMPOS_SIMPLES[0],
  { chave: "carencia", rotulo: "Carência (meses)", tipo: "inteiro" },
  CAMPOS_SIMPLES[1],
  CAMPOS_SIMPLES[2],
  { chave: "iof", rotulo: "IOF", tipo: "percentual" },
  CAMPOS_SIMPLES[3],
] as const

const CAMPOS_OUTROS = [
  { chave: "valor", rotulo: "Valor total de outros financiamentos", tipo: "moeda" },
  { chave: "parcela", rotulo: "Parcela mensal de outros financiamentos", tipo: "moeda" },
] as const

export function FormularioFinanciamento() {
  const tela = useFormularioSecao({ secao: "financeiro" })
  const financiamento = usePlanStore((s) => s.resultado?.financiamento)
  return (
    <TelaFormulario
      tela={tela}
      titulo="Financiamento"
      introducao="Recursos de terceiros que ajudam a abrir o negócio. Deixe em branco o que não se aplica."
      blocoAvaliacao="financeiro/financiamento"
    >
      <CartaoFinanciamento
        chave="principal"
        titulo="Financiamento principal"
        descricao="Tabela Price, com carência opcional."
        orientacao={ORIENTACOES_FINANCEIRO.finPrincipal}
        campos={CAMPOS_PRINCIPAL}
      />
      <CartaoFinanciamento chave="fin2" titulo="Segundo financiamento" orientacao={ORIENTACOES_FINANCEIRO.fin2} campos={CAMPOS_SIMPLES} sufixo="financiamento 2" />
      <CartaoFinanciamento chave="fin3" titulo="Terceiro financiamento" orientacao={ORIENTACOES_FINANCEIRO.fin3} campos={CAMPOS_SIMPLES} sufixo="financiamento 3" />
      <CartaoFinanciamento chave="outros" titulo="Outros financiamentos" orientacao={ORIENTACOES_FINANCEIRO.finOutros} campos={CAMPOS_OUTROS} />
      <CartaoSecao titulo="Resumo do financiamento" orientacao={ORIENTACOES_FINANCEIRO.resumoFinanciamento}>
        <TabelaTotais
          rotulo="Totais do financiamento"
          linhas={[
            { rotulo: "Total financiado", valor: financiamento?.total ?? 0 },
            { rotulo: "IOF do financiamento principal", valor: financiamento?.iof ?? 0 },
            { rotulo: "Parcela do financiamento principal", valor: financiamento?.parcela ?? 0 },
            { rotulo: "Parcela mensal total", valor: financiamento?.parcelaDre ?? 0 },
          ]}
        />
      </CartaoSecao>
      <TabelaAmortizacao />
    </TelaFormulario>
  )
}
