// @vitest-environment node
import { describe, expect, it } from "vitest"
import { financeiroSchema } from "@/features/financeiro/schema"
import type { Financeiro } from "@/types/business-plan"
import { anosDosMeses, calcularSazonalidade, type EntradaSazonalidade } from "../sazonalidade"
import { calcularCadeia } from "./helpers/cadeia"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

const ABAS = ["Sazonalidade", "Sazonalidade2", "Sazonalidade3", "Sazonalidade4", "Sazonalidade5"]
const COLUNAS = ["C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"]
const DIA_MS = 86_400_000

/** Serial do Excel (sistema 1900, depois de março de 1900) para data ISO; 25569 = 1970-01-01. */
const serialParaIso = (serial: number) => new Date((serial - 25569) * DIA_MS).toISOString().slice(0, 10)

function entradaDe(f: Financeiro): EntradaSazonalidade {
  const { dre, tributos, financiamento, investimento } = calcularCadeia(f)
  return {
    dre,
    federaisPorMes: tributos.federaisPorMes,
    parcelasMensais: financiamento.parcelasMensais,
    investimentoTotal: investimento.investimentoTotal,
    sazonalidade: f.sazonalidade,
    dataInicio: f.dataInicio,
  }
}

describe.each(CENARIOS)("sazonalidade de 5 anos (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num, bruto } = celulas(fixture)
  const r = calcularSazonalidade(entradaDe(financeiroDeCelulas(fixture)))

  /** Razão: número da planilha, ou `null` onde o Excel dá #DIV/0!. */
  const confereRazao = (valor: number | null, ref: string) => {
    const esperado = bruto(ref)
    return typeof esperado === "number" ? expect(valor).toBeCloseTo(esperado, 2) : expect(valor).toBeNull()
  }

  it("5 anos de 12 meses", () => {
    expect(r.anos).toHaveLength(5)
    r.anos.forEach((ano) => expect(ano).toHaveLength(12))
  })

  describe.each(ABAS.map((aba, i) => [aba, i] as const))("%s", (aba, i) => {
    const primeiro = i === 0
    const linhas = {
      receita: 10, custosVariaveis: 11, margem: 12, custosFixos: 13, resultadoOperacional: 14,
      investimentos: 15, outrosInvestimentos: 16, resultadoLiquido: 17, aporte: 18, acumulado: 19,
      lucratividade: primeiro ? 20 : 21, rentabilidade: primeiro ? 21 : 22,
    }
    const camposNumericos = [
      "receita", "custosVariaveis", "margem", "custosFixos", "resultadoOperacional", "investimentos",
      "outrosInvestimentos", "resultadoLiquido", "aporte", "acumulado",
    ] as const

    it.each(camposNumericos)("%s", (campo) => {
      COLUNAS.forEach((col, mes) =>
        expect(r.anos[i][mes][campo], `${aba}!${col}${linhas[campo]}`).toBeCloseTo(num(`${aba}!${col}${linhas[campo]}`), 2),
      )
    })

    it("lucratividade e rentabilidade", () => {
      COLUNAS.forEach((col, mes) => {
        confereRazao(r.anos[i][mes].lucratividade, `${aba}!${col}${linhas.lucratividade}`)
        confereRazao(r.anos[i][mes].rentabilidade, `${aba}!${col}${linhas.rentabilidade}`)
      })
    })

    it("datas (linha 9, somas de 30 e 31 dias da planilha)", () => {
      COLUNAS.forEach((col, mes) => expect(r.anos[i][mes].data, `${aba}!${col}9`).toBe(serialParaIso(num(`${aba}!${col}9`))))
    })
  })

  it("acumulado desde o início da atividade (Sazonalidade2..5 linha 20)", () => {
    ABAS.slice(1).forEach((aba, k) =>
      COLUNAS.forEach((col, mes) =>
        expect(r.anos[k + 1][mes].acumuladoDesdeInicio, `${aba}!${col}20`).toBeCloseTo(num(`${aba}!${col}20`), 2),
      ),
    )
  })

  it("Plan1!B1:BI2 acumulados operacional e líquido", () => {
    expect(r.acumuladoOperacional).toHaveLength(60)
    expect(r.acumuladoLiquido).toHaveLength(60)
    r.acumuladoOperacional.forEach((v, m) => expect(v, `Plan1 linha 1 mês ${m + 1}`).toBeCloseTo(num(`Plan1!${coluna(m)}1`), 2))
    r.acumuladoLiquido.forEach((v, m) => expect(v, `Plan1 linha 2 mês ${m + 1}`).toBeCloseTo(num(`Plan1!${coluna(m)}2`), 2))
  })

  it("necessidade de capital de giro do primeiro ano (Sazonalidade!M29)", () => {
    // M29 = IF(N19>0, 0, -N19); a célula não está na fixture, então deriva-se do N19 de ouro.
    const n19 = num("Sazonalidade!N19")
    expect(r.necessidadeCapitalGiroPrimeiroAno).toBeCloseTo(n19 > 0 ? 0 : -n19, 2)
  })

  it("lucratividade do primeiro ano (Sazonalidade!K31)", () => {
    // K31 = SUM(C17:N17) / SUM(C10:N10), reconstruída das células de ouro.
    const soma = (linha: number) => COLUNAS.reduce((total, col) => total + num(`Sazonalidade!${col}${linha}`), 0)
    expect(r.lucratividadeAno1).toBeCloseTo(soma(17) / soma(10), 6)
  })
})

/** Nome de coluna A1 de Plan1 para o mês `m` (0 = B). */
function coluna(m: number): string {
  const n = m + 2
  return n <= 26 ? String.fromCharCode(64 + n) : String.fromCharCode(64 + Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26))
}

describe("sazonalidade, casos de borda", () => {
  const base = () => {
    const f = financeiroSchema.parse({})
    f.faturamento.produtos = [{ descricao: "", quantidade: 10, custoUnitario: 20, preco: 100 }]
    return f
  }

  it("estágio NA zera receita e custo fixo e deixa a lucratividade null", () => {
    const f = base()
    f.custosFixos.agua = 100
    f.sazonalidade.anos[0].estagio[2] = "NA"
    const { anos } = calcularSazonalidade(entradaDe(f))
    expect(anos[0][2].receita).toBe(0)
    expect(anos[0][2].custosFixos).toBe(0)
    expect(anos[0][2].lucratividade).toBeNull()
    expect(anos[0][3].lucratividade).not.toBeNull()
  })

  it("faturamento zero: razões null e nenhum NaN ou infinito", () => {
    const r = calcularSazonalidade(entradaDe(financeiroSchema.parse({})))
    r.anos.flat().forEach((mes) => {
      expect(mes.lucratividade).toBeNull()
      expect(mes.rentabilidade).toBeNull()
      Object.values(mes).filter((v) => typeof v === "number").forEach((v) => expect(Number.isFinite(v)).toBe(true))
    })
    expect(r.lucratividadeAno1).toBeNull()
    expect(Number.isFinite(r.necessidadeCapitalGiroPrimeiroAno)).toBe(true)
  })

  it("variação do custo fixo escala o custo fixo do ano", () => {
    const f = base()
    f.custosFixos.agua = 100
    f.sazonalidade.anos[1].variacaoCustoFixo = 0.1
    const { anos } = calcularSazonalidade(entradaDe(f))
    expect(anos[1][0].custosFixos).toBeCloseTo(anos[0][0].custosFixos * 1.1, 6)
  })

  it("tributo de outro ano muda o custo variável só dos meses daquele ano", () => {
    const entrada = entradaDe(base())
    const { receita } = entrada.dre
    const antes = calcularSazonalidade(entrada).anos.flat()
    const federaisPorMes = entrada.federaisPorMes.map((v, i) => (i < 12 ? v : v + receita * 0.01))
    const depois = calcularSazonalidade({ ...entrada, federaisPorMes }).anos.flat()
    depois.forEach((mes, i) =>
      expect(mes.custosVariaveis).toBeCloseTo(antes[i].custosVariaveis + (i < 12 ? 0 : mes.receita * 0.01), 6),
    )
    expect(receita).toBeGreaterThan(0)
  })

  it("aporte de capital fica em 0 no MVP", () => {
    const { anos } = calcularSazonalidade(entradaDe(base()))
    anos.flat().forEach((mes) => expect(mes.aporte).toBe(0))
  })
})

describe("ano-calendário dos meses", () => {
  it("início em janeiro: 12 meses por ano", () => {
    const anos = anosDosMeses("2026-01-01")
    expect(anos).toHaveLength(60)
    expect([anos[0], anos[11], anos[12], anos[59]]).toEqual([2026, 2026, 2027, 2030])
  })

  it("início no meio do ano vira em janeiro", () => {
    const anos = anosDosMeses("2026-10-15")
    expect(anos.slice(0, 4)).toEqual([2026, 2026, 2026, 2027])
    expect([anos[14], anos[15], anos[59]]).toEqual([2027, 2028, 2031])
  })

  it("não segue o desvio das datas da planilha", () => {
    // 31/01/2026 + 11 x 31 dias = 07/01/2027 na linha 9, mas o 12º mês é dezembro de 2026.
    expect(anosDosMeses("2026-01-31")[11]).toBe(2026)
  })
})
