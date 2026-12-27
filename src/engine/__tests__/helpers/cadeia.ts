import type { Financeiro } from "@/types/business-plan"
import { calcularCustosFixos, calcularOutrosCustosVariaveis } from "../../custos"
import { calcularDre } from "../../dre"
import { calcularPessoal } from "../../encargos"
import { calcularFaturamento } from "../../faturamento"
import { calcularFinanciamento } from "../../financiamento"
import { calcularInvestimento } from "../../investimento"
import { anosDosMeses } from "../../sazonalidade"
import { calcularTributos } from "../../tributos"

/** Encadeia os módulos do motor como a planilha encadeia as abas, e devolve cada resultado intermediário. */
export function calcularCadeia(f: Financeiro) {
  const fat = calcularFaturamento(f)
  const pessoal = calcularPessoal(f)
  const custosFixos = calcularCustosFixos(f, pessoal, calcularInvestimento(f))
  const financiamento = calcularFinanciamento(f)
  const { parcelaDre } = financiamento
  const tributos = calcularTributos(f, {
    faturamento: fat.faturamento,
    vendasProdutos: fat.produtos,
    cmv: fat.cmv,
    cds: fat.cds,
    folha: pessoal.folha,
    proLabore: pessoal.proLaboreComInss,
    custosFixos: custosFixos.total,
    parcelaFinanciamento: parcelaDre,
  }, anosDosMeses(f.dataInicio))
  const dre = calcularDre({
    faturamento: fat.faturamento,
    cmv: fat.cmv,
    cds: fat.cds,
    prazos: f.prazosEstoques,
    tributos,
    outrosCV: calcularOutrosCustosVariaveis(f, fat.faturamento),
    custosFixos,
    parcelaFinanciamento: parcelaDre,
  })
  const investimento = calcularInvestimento(f, { custosVariaveis: dre.custosVariaveis, custosFixos: dre.custosFixos })
  return { fat, tributos, financiamento, dre, investimento }
}
