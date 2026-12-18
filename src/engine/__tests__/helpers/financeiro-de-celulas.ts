import { financeiroSchema } from "@/features/financeiro/schema"
import type { Financeiro } from "@/types/business-plan"
import type { Fixture } from "./celulas"

type Entradas = Fixture["entradas"]
type Valor = number | string
type Colunas = Record<string, string>

const comValor = <T extends Record<string, Valor | undefined>>(campos: T) =>
  Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined))

/** Linhas `de`..`ate` da aba, uma por linha, cortando as vazias do fim. Cada coluna vira um campo. */
function linhas(e: Entradas, aba: string, de: number, ate: number, colunas: Colunas) {
  const todas = Array.from({ length: ate - de + 1 }, (_, i) =>
    comValor(Object.fromEntries(Object.entries(colunas).map(([campo, col]) => [campo, e[`${aba}!${col}${de + i}`]]))),
  )
  return todas.slice(0, todas.findLastIndex((l) => Object.keys(l).length > 0) + 1)
}

/** Grupo de InvestFixo: taxa na linha do grupo, itens em D. */
const grupoInvest = (e: Entradas, linhaTaxa: number, de: number, ate: number) => ({
  ...comValor({ taxaDepreciacao: e[`InvestFixo!E${linhaTaxa}`] }),
  itens: linhas(e, "InvestFixo", de, ate, { valor: "D" }),
})

const tipoRegime = (e: Entradas) =>
  (["MEI", "SIMPLES", "PRESUMIDO", "REAL"] as const)[[37, 38, 39, 40].findIndex((l) => e[`Tributos!C${l}`] === "X")] ?? "SIMPLES"

const CUSTOS_FIXOS = {
  agua: 11, luz: 12, telefone: 13, contador: 14, despesasVeiculos: 15, materialExpediente: 16, aluguel: 17,
  seguros: 18, propaganda: 19, manutencao: 21, condominio: 22, viagem: 23, servicosTerceiros: 24, onibusTaxisSelos: 25,
}

const COLUNAS_MES = ["C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"]

/**
 * Sazonalidade!C23:N25. Nos anos 2 a 5 a planilha só tem fórmulas que seguem o ano 1 (estágio, índice) ou a própria
 * célula C25; o domínio guarda os 5 anos, então o ano 1 é copiado para todos (docs/calculos.md, C-SAZ-02).
 */
function sazonalidade(e: Entradas) {
  const mensal = (linha: number) => {
    const valores = COLUNAS_MES.map((c) => e[`Sazonalidade!${c}${linha}`])
    return valores.every((v) => v !== undefined) ? valores : undefined
  }
  const ano = { estagio: mensal(23), indice: mensal(24), variacaoCustoFixo: e["Sazonalidade!C25"] }
  return { anos: Array.from({ length: 5 }, () => ({ ...ano })) }
}

/**
 * Monta um `Financeiro` completo a partir das ENTRADAS da fixture (células de entrada da planilha),
 * seguindo a tabela célula -> caminho do relatório da Task 5. Células ausentes ficam com o padrão do schema.
 * Cresce a cada task do motor.
 */
export function financeiroDeCelulas({ entradas: e }: Fixture): Financeiro {
  return financeiroSchema.parse({
    dataInicio: e["Capa!I28"],
    investimentoFixo: {
      construcoes: grupoInvest(e, 9, 10, 10),
      maquinas: grupoInvest(e, 11, 12, 21),
      moveis: grupoInvest(e, 22, 23, 32),
      computadores: grupoInvest(e, 33, 34, 43),
      taxaFranquia: grupoInvest(e, 44, 45, 45),
      veiculos: grupoInvest(e, 46, 47, 49),
      outros: { itens: linhas(e, "InvestFixo", 51, 60, { valor: "D", taxaDepreciacao: "E" }) },
    },
    prazosEstoques: comValor({
      percentualPrazoVenda: e["PrazosEstoques!C11"],
      diasPrazoVenda: e["PrazosEstoques!D11"],
      percentualPrazoCompra: e["PrazosEstoques!C17"],
      diasPrazoCompra: e["PrazosEstoques!D17"],
      diasEstoque: e["PrazosEstoques!C21"],
      estoqueInicial: e["PrazosEstoques!C25"],
    }),
    faturamento: {
      produtos: linhas(e, "Faturamento", 19, 119, { quantidade: "C", custoUnitario: "D", preco: "F" }),
      servicos: linhas(e, "Faturamento", 128, 191, { quantidade: "C", custoUnitario: "D", preco: "F" }),
    },
    maoDeObra: {
      funcionarios: linhas(e, "MaodeObra", 9, 19, { quantidade: "C", salario: "D" }),
      ...comValor({
        aliquotaEncargos: e["Calculo Encargos!C118"],
        proLabore: e["MaodeObra!C25"],
        aliquotaInssProLabore: e["MaodeObra!C26"],
      }),
    },
    custosFixos: {
      ...comValor(Object.fromEntries(Object.entries(CUSTOS_FIXOS).map(([campo, l]) => [campo, e[`CustoFixo!D${l}`]]))),
      outros: linhas(e, "CustoFixo", 27, 61, { valor: "D" }),
    },
    outrosCustosVariaveis: {
      comissoes: linhas(e, "OutrosCVs", 12, 21, { percentualFaturamento: "C", percentualComissao: "D" }),
      cartoes: linhas(e, "OutrosCVs", 27, 34, { percentualFaturamento: "C", percentualComissao: "D" }),
      outros: linhas(e, "OutrosCVs", 44, 53, { valor: "C" }),
      ...comValor({ inadimplencia: e["OutrosCVs!B38"] }),
    },
    financiamentos: {
      principal: comValor({
        valor: e["Financiamento!C10"],
        carencia: e["Financiamento!C11"],
        prazo: e["Financiamento!C12"],
        juros: e["Financiamento!C13"],
        tarifas: e["Financiamento!C15"],
      }),
      fin2: comValor({
        valor: e["Financiamento!C85"],
        prazo: e["Financiamento!C86"],
        juros: e["Financiamento!C87"],
        tarifas: e["Financiamento!C88"],
      }),
      fin3: comValor({
        valor: e["Financiamento!C96"],
        prazo: e["Financiamento!C97"],
        juros: e["Financiamento!C98"],
        tarifas: e["Financiamento!C99"],
      }),
      outros: comValor({ valor: e["Financiamento!C107"], parcela: e["Financiamento!C109"] }),
    },
    sazonalidade: sazonalidade(e),
    indicadores: comValor({ lucroDesejado: e["Indicadores!C28"] }),
    regimeTributario: {
      tipo: tipoRegime(e),
      atividades: linhas(e, "TributosSimples", 12, 23, { atividade: "B", receitaMensal: "E" }),
      // Campos de outras variantes são descartados pelo schema (MEI usa `ocupacao`; Presumido e Real, ISS e ICMS).
      ...comValor({
        ocupacao: e["TributosEI!B12"],
        aliquotaIss: e["TributosPres!B38"],
        icmsVendasSulSudeste: e["TributosPres!C12"],
        icmsVendasNorteNordeste: e["TributosPres!C13"],
        icmsComprasSulSudeste: e["TributosPres!C19"],
        icmsComprasNorteNordeste: e["TributosPres!C20"],
      }),
    },
  })
}
