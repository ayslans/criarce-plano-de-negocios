import type { Financeiro } from "@/types/business-plan"
import type { Pessoal } from "./encargos"
import type { Investimento } from "./investimento"
import { soma } from "./soma"

export interface ItemCusto {
  nome: string
  valor: number
}

/** Nome exibido e campo de `custosFixos` de CustoFixo!D11:D19 e D21:D25. */
const FIXOS_ANTES_DEPRECIACAO = [
  ["Água", "agua"], ["Luz", "luz"], ["Telefone", "telefone"], ["Contador", "contador"],
  ["Despesas com Veículos", "despesasVeiculos"], ["Material de Expediente e Consumo", "materialExpediente"],
  ["Aluguel", "aluguel"], ["Seguros", "seguros"], ["Propaganda e Publicidade", "propaganda"],
] as const
const FIXOS_APOS_DEPRECIACAO = [
  ["Manutenção", "manutencao"], ["Condomínio", "condominio"], ["Despesas de Viagem", "viagem"],
  ["Serviços de Terceiros", "servicosTerceiros"], ["Ônibus, Táxis e Selos", "onibusTaxisSelos"],
] as const

/** CustoFixo!D9:D26 (itens na ordem da planilha) e D62 (total). */
export function calcularCustosFixos(f: Financeiro, pessoal: Pessoal, investimento: Investimento) {
  const { custosFixos } = f
  const informados = (lista: readonly (readonly [string, keyof typeof custosFixos])[]): ItemCusto[] =>
    lista.map(([nome, campo]) => ({ nome, valor: custosFixos[campo] as number }))
  const itens: ItemCusto[] = [
    { nome: "Mão-de-Obra + Encargos", valor: pessoal.totalMaoDeObra },
    { nome: "Retirada dos Sócios (Pró-Labore)", valor: pessoal.proLaboreComInss },
    ...informados(FIXOS_ANTES_DEPRECIACAO),
    { nome: "Depreciação Mensal", valor: investimento.depreciacaoCustoFixo },
    ...informados(FIXOS_APOS_DEPRECIACAO),
    { nome: "Outros", valor: soma(custosFixos.outros.map((o) => o.valor)) },
  ]
  return { itens, total: soma(itens.map((i) => i.valor)) }
}

export interface OutrosCustosVariaveis {
  comissoes: number
  cartoes: number
  inadimplencia: number
  outros: number
}

const sobreFaturamento = (linhas: { percentualFaturamento: number; percentualComissao: number }[], faturamento: number) =>
  soma(linhas.map((l) => l.percentualFaturamento * faturamento * l.percentualComissao))

/**
 * OutrosCVs!E22 (comissões), E35 (cartões), C54 (outros) e DRE!E19 (inadimplência = OutrosCVs!B38 x receita).
 * `faturamento` é o nome `Faturamento` (a receita do DRE!E10 tem o mesmo valor).
 */
export function calcularOutrosCustosVariaveis(f: Financeiro, faturamento: number): OutrosCustosVariaveis {
  const { comissoes, cartoes, inadimplencia, outros } = f.outrosCustosVariaveis
  return {
    comissoes: sobreFaturamento(comissoes, faturamento),
    cartoes: sobreFaturamento(cartoes, faturamento),
    inadimplencia: inadimplencia * faturamento,
    outros: soma(outros.map((o) => o.valor)),
  }
}
