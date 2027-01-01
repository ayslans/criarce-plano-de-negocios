// @vitest-environment node
import { describe, expect, it } from "vitest"
import { financeiroSchema } from "@/features/financeiro/schema"
import type { Financeiro } from "@/types/business-plan"
import { calcularCustosFixos } from "../custos"
import { calcularPessoal } from "../encargos"
import { calcularFaturamento } from "../faturamento"
import { calcularFinanciamento } from "../financiamento"
import { calcularInvestimento } from "../investimento"
import { anosDosMeses } from "../sazonalidade"
import { type BaseTributos, type ColunaTributos, calcularTributos as calcularTributosDosAnos } from "../tributos"
import { TABELAS_ALIQUOTAS, TETO_ISS_ANEXO3, cppLc123DoAno } from "../tabelas/aliquotas"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

const SOFTWARE =
  "elaboração de programas de computadores, inclusive jogos eletrônicos, desde que desenvolvidos em estabelecimento do optante"

// Ano fixo: a 6ª faixa do Simples muda em 2027, e a data de início padrão é hoje.
const calcularTributos = (f: Financeiro, b: BaseTributos, anos = anosDosMeses("2026-01-01")) =>
  calcularTributosDosAnos(f, b, anos)

/** Base dos tributos a partir do motor. `Financ.Parcela` (Financiamento!C115) vem de `calcularFinanciamento`. */
function baseDe(f: Financeiro, parcelaFinanciamento = calcularFinanciamento(f).parcelaDre): BaseTributos {
  const fat = calcularFaturamento(f)
  const pessoal = calcularPessoal(f)
  return {
    faturamento: fat.faturamento,
    vendasProdutos: fat.produtos,
    cmv: fat.cmv,
    cds: fat.cds,
    folha: pessoal.folha,
    proLabore: pessoal.proLaboreComInss,
    custosFixos: calcularCustosFixos(f, pessoal, calcularInvestimento(f)).total,
    parcelaFinanciamento,
  }
}

const COLUNA_EXCEL = { mei: "C", simples: "E", presumido: "G", real: "I" } as const
const LINHA_IMPOSTO = { ir: 11, csll: 12, cofins: 13, pis: 14, ipi: 15, icms: 16, iss: 17 } as const
const LINHA_ENCARGO = {
  inss: 23, sesi: 24, senai: 25, sebrae: 26, incra: 27, fgts: 28, acidente: 29, salarioEducacao: 30,
} as const

const calculada = (c: ColunaTributos) => {
  if (c.vetado) throw new Error(`Coluna vetada: ${c.motivo}`)
  return c
}

describe.each(CENARIOS)("tributos (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num, bruto } = celulas(fixture)
  const f = financeiroDeCelulas(fixture)
  const r = calcularTributos(f, baseDe(f))

  describe.each(Object.entries(COLUNA_EXCEL))("coluna %s (Tributos!%s)", (regime, col) => {
    const coluna = r[regime as keyof typeof COLUNA_EXCEL]
    const linha11 = bruto(`Tributos!${col}11`)

    if (typeof linha11 === "string") {
      it(`vetada com o texto de ${col}11`, () => expect(coluna).toEqual({ vetado: true, motivo: linha11 }))
      return
    }

    it.each(Object.entries(LINHA_IMPOSTO))("%s (linha %i)", (campo, l) => {
      expect(calculada(coluna)[campo as keyof typeof LINHA_IMPOSTO]).toBeCloseTo(num(`Tributos!${col}${l}`), 2)
    })
    it.each(Object.entries(LINHA_ENCARGO))("encargo %s (linha %i)", (campo, l) =>
      expect(calculada(coluna).encargos[campo as keyof typeof LINHA_ENCARGO]).toBeCloseTo(num(`Tributos!${col}${l}`), 2),
    )
    it(`total de impostos (${col}19), percentual (${col}20), encargos (${col}31) e total geral (${col}33)`, () => {
      const c = calculada(coluna)
      expect(c.encargos.total).toBeCloseTo(num(`Tributos!${col}31`), 2)
      expect(c.totalImpostos).toBeCloseTo(num(`Tributos!${col}19`), 2)
      expect(c.percentual).toBeCloseTo(num(`Tributos!${col}20`), 6)
      expect(c.totalGeral).toBeCloseTo(num(`Tributos!${col}33`), 2)
    })
  })

  it("escolhido segue o X de Tributos!C37:C40", () => {
    const linha = [37, 38, 39, 40].findIndex((l) => fixture.entradas[`Tributos!C${l}`] === "X")
    const regime = (["mei", "simples", "presumido", "real"] as const)[linha]
    expect(r.escolhido).toBe(r[regime])
    expect(r.escolhido.vetado).toBe(typeof bruto(`Tributos!${COLUNA_EXCEL[regime]}11`) === "string")
  })

  it("valores do DRE (E16, E17, E18, E52, E53)", () => {
    expect(r.dre.federais).toBeCloseTo(num("DRE!E16"), 2)
    expect(r.dre.icms).toBeCloseTo(num("DRE!E17"), 2)
    expect(r.dre.iss).toBeCloseTo(num("DRE!E18"), 2)
    expect(r.dre.irpj).toBeCloseTo(num("DRE!E52"), 2)
    expect(r.dre.csll).toBeCloseTo(num("DRE!E53"), 2)
  })
})

/** Financeiro sintético: só regime e atividades; a base dos tributos é passada à mão. */
const financeiro = (regimeTributario: unknown): Financeiro => financeiroSchema.parse({ regimeTributario })

const base = (b: Partial<BaseTributos>): BaseTributos => ({
  faturamento: 0, vendasProdutos: 0, cmv: 0, cds: 0, folha: 0, proLabore: 0, custosFixos: 0, parcelaFinanciamento: 0, ...b,
})

const OCUPACAO_COM =
  "Comerciante De Equipamentos E Suprimentos De Informática (Redação Dada Pela Resolução Cgsn Nº 104, De 2012)"
const MOTIVO_LIMITE_MEI = "FATURAMENTO EXCEDE O PERMITIDO              R$ 81.000,00 AO ANO"

describe("MEI (sintético, ImpostoDetalhado!C38 e Tributos!C11)", () => {
  const mei = (faturamento: number, ocupacao = OCUPACAO_COM) =>
    calcularTributos(financeiro({ tipo: "MEI", ocupacao, atividades: [] }), base({ faturamento })).mei

  it("faturamento mensal acima de LimiteEI / 12 veta o MEI", () => {
    expect(mei(TABELAS_ALIQUOTAS.limiteEI / 12 + 0.01)).toEqual({ vetado: true, motivo: MOTIVO_LIMITE_MEI })
  })
  it("no limite exato (Rbruta = LimiteEI) o MEI vale", () => {
    // 6750 x 12 = 81000, que não é > LimiteEI.
    expect(calculada(mei(6750)).ir).toBe(48.7)
  })
  it("ocupação fora da tabela EI vira 'Atividade Vetada'", () => {
    expect(mei(1000, "EMPRESA VETADA AO EI")).toEqual({ vetado: true, motivo: "Atividade Vetada" })
  })
  it("classe SERV paga 52,70; busca ignora maiúsculas como o VLOOKUP", () => {
    expect(calculada(mei(1000, "VIDRACEIRO DE EDIFICAÇÕES")).ir).toBe(52.7)
  })
  it("total geral (C33) é só o DAS e o percentual é DAS / faturamento", () => {
    const c = calculada(mei(1000))
    expect(c.totalGeral).toBe(48.7)
    expect(c.percentual).toBeCloseTo(0.0487, 10)
  })
})

describe("Simples (sintético, ImpostoDetalhado!E4:F15 e Tributos!E11)", () => {
  const simples = (atividades: { atividade: string; receitaMensal: number }[], b: Partial<BaseTributos>) =>
    calcularTributos(financeiro({ tipo: "SIMPLES", atividades }), base(b))

  it("anexo IV: Tab4Serv e encargos de INSS e acidente", () => {
    // Rbruta = 50000 x 12 = 600000, faixa 360000,01 (Aliquotas!C94 = 0,18, D94 = 4500).
    // DAS = 50000 x 0,18 - 4500 / 12 = 9000 - 375 = 8625.
    // INSS = (10000 + 2000) x 0,2 = 2400; FGTS = 10000 x 0,08 = 800; acidente = 10000 x 0,03 = 300; total 3500.
    const r = simples(
      [{ atividade: "construção de imóveis e obras de engenharia em geral, inclusive sob a forma de subempreitada", receitaMensal: 50000 }],
      { faturamento: 50000, folha: 10000, proLabore: 2000 },
    )
    const c = calculada(r.simples)
    expect(c.ir).toBeCloseTo(8625, 2)
    expect(c.encargos).toEqual({ inss: 2400, sesi: 0, senai: 0, sebrae: 0, incra: 0, fgts: 800, acidente: 300, salarioEducacao: 0, total: 3500 })
    expect(c.totalGeral).toBeCloseTo(12125, 2)
    expect(r.dre.federais).toBeCloseTo(8625, 2)
  })

  it("indústria: Tab2Ind com dedução", () => {
    // Rbruta = 40000 x 12 = 480000, faixa 360000,01 (Aliquotas!C27 = 0,078, D27 = 5940).
    // DAS = 40000 x 0,078 - 5940 / 12 = 3120 - 495 = 2625.
    const r = simples([{ atividade: "Indústria", receitaMensal: 40000 }], { faturamento: 40000 })
    expect(calculada(r.simples).ir).toBeCloseTo(2625, 2)
  })

  describe("anexo V da planilha pela LC 123 (C-TRB-04)", () => {
    const comAtividade = (atividade: string, receitaMensal: number, folha = 0, proLabore = 0) =>
      calcularTributos(
        financeiroSchema.parse({
          regimeTributario: { tipo: "SIMPLES", atividades: [{ atividade, receitaMensal }] },
          maoDeObra: { proLabore },
        }),
        base({ faturamento: receitaMensal, folha, proLabore: proLabore * 1.11 }),
      )
    const das = (...args: Parameters<typeof comAtividade>) => calculada(comAtividade(...args).simples).ir

    it("sem folha usa o Anexo V, e o DAS chega à DRE", () => {
      // RBT12 = 360000, 2ª faixa: 30000 x 18% - 4500 / 12 = 5025.
      const r = comAtividade(SOFTWARE, 30000)
      expect(calculada(r.simples).ir).toBeCloseTo(5025, 2)
      expect(r.dre.federais).toBeCloseTo(5025, 2)
    })

    it("sem funcionários, o fator r soma pró-labore e a CPP de dentro do DAS e muda de anexo em 28%", () => {
      // DAS no Anexo III = 30000 x 11,2% - 9360 / 12 = 2580; CPP = 2580 x 43,4% = 1119,72.
      // 28% de 30000 = 8400, então o pró-labore de corte é 7280,28.
      expect(das(SOFTWARE, 30000, 0, 7281)).toBeCloseTo(2580, 2)
      expect(das(SOFTWARE, 30000, 0, 7280)).toBeCloseTo(5025, 2)
    })

    it("com funcionários, o fator r soma 13º, terço de férias e o FGTS sobre eles", () => {
      // Salário de 900 no mês: 13º 900 / 12 = 75 e terço de férias 300 / 12 = 25, total 1000; FGTS de 8% = 80, então 1,2 x folha.
      // Corte: (8400 - CPP 1119,72) / 1,2 = 6066,90. Sem o terço seria 6222,46; sem 13º e férias, 6741,00; sem FGTS, 6552,25;
      // com férias como um salário a mais, 5643,63.
      expect(das(SOFTWARE, 30000, 6067)).toBeCloseTo(2580, 2)
      expect(das(SOFTWARE, 30000, 6066)).toBeCloseTo(5025, 2)
    })

    it("com funcionários e pró-labore, só a folha gera 13º e férias", () => {
      // 3000 x 1,2 = 3600; falta 8400 - 3600 - 1119,72 = 3680,28 de pró-labore, contado uma vez.
      expect(das(SOFTWARE, 30000, 3000, 3681)).toBeCloseTo(2580, 2)
      expect(das(SOFTWARE, 30000, 3000, 3680)).toBeCloseTo(5025, 2)
    })

    it("Anexo III só vale se o fator r chega a 28% com a CPP do próprio Anexo III", () => {
      // 7100 + CPP do III 1119,72 = 8219,72 (27,4%). Com a CPP do V (5025 x 27,85% = 1399,46) daria 28,3%.
      expect(das(SOFTWARE, 30000, 0, 7100)).toBeCloseTo(5025, 2)
    })

    it("5ª faixa do Anexo III: ISS limitado a 5% aumenta a CPP", () => {
      // RBT12 3600000: efetiva 21% - 125640 / 3600000 = 17,51%. CPP = 300000 x 12,51% x 65,26% = 24492,08.
      // 28% = 84000, corte em 59507,92. Sem o limite a CPP seria 22798,02.
      expect(das(SOFTWARE, 300000, 0, 59508)).toBeCloseTo(52530, 2)
      expect(das(SOFTWARE, 300000, 0, 59507)).toBeCloseTo(63825, 2)
    })

    it.each([
      // Comércio: 15000 x (7,3% - 5940 / 360000) x 41,5% = 351,71 de CPP; DAS da planilha 15000 x 4% = 600.
      ["Comércio", 7489, 600],
      // Anexo IV não tem CPP no DAS; DAS 15000 x (9% - 8100 / 360000) = 1012,50.
      ["serviço de vigilância, limpeza ou conservação", 7841, 1012.5],
    ])("com %s junto, o corte segue a CPP de cada atividade", (outra, corte, dasOutra) => {
      // Software no III: 15000 x 8,6% = 1290 de DAS e 559,86 de CPP; no V: 15000 x 16,75% = 2512,50.
      const total = (proLabore: number) =>
        calculada(
          calcularTributos(
            financeiroSchema.parse({
              regimeTributario: {
                tipo: "SIMPLES",
                atividades: [{ atividade: SOFTWARE, receitaMensal: 15000 }, { atividade: outra, receitaMensal: 15000 }],
              },
              maoDeObra: { proLabore },
            }),
            base({ faturamento: 30000 }),
          ).simples,
        ).ir
      expect(total(corte)).toBeCloseTo(1290 + dasOutra, 2)
      expect(total(corte - 1)).toBeCloseTo(2512.5 + dasOutra, 2)
    })

    it.each([
      [15000, 2325], // RBT12 180000 (fim da 1ª): 15,5%
      [60000, 10875], // 720000 (fim da 3ª): 19,5% - 9900 / 12
      [150000, 29325], // 1800000 (fim da 4ª): 20,5% - 17100 / 12
      [300000, 63825], // 3600000 (fim da 5ª): 23% - 62100 / 12
      [400000, 77000], // 4800000 (fim da 6ª): 30,5% - 540000 / 12
    ])("Anexo V com receita mensal %i", (receita, esperado) => expect(das(SOFTWARE, receita)).toBeCloseTo(esperado, 2))

    it("a dedução é proporcional à receita da atividade", () => {
      // RBT12 = 600000: alíquota efetiva 19,5% - 9900 / 600000 = 17,85%. 100 de receita dão 17,85, não 19,50 - 825.
      const r = simples([{ atividade: SOFTWARE, receitaMensal: 100 }], { faturamento: 50000 })
      expect(calculada(r.simples).ir).toBeCloseTo(17.85, 2)
    })

    it("contribuição patronal já está no DAS: só o FGTS fica à parte", () => {
      const { encargos } = calculada(comAtividade(SOFTWARE, 30000, 5000, 2000).simples)
      expect(encargos).toMatchObject({ inss: 0, acidente: 0, fgts: 400, total: 400 })
    })

    it("vigilância e limpeza seguem o Anexo IV, com INSS e acidente à parte", () => {
      // 30000 x 9% - 8100 / 12 = 2025, mesmo com fator r alto. INSS (10000) x 20%, acidente x 3%.
      const c = calculada(comAtividade("serviço de vigilância, limpeza ou conservação", 30000, 10000).simples)
      expect(c.ir).toBeCloseTo(2025, 2)
      expect(c.encargos).toMatchObject({ inss: 2000, acidente: 300, fgts: 800 })
    })

    it("transporte de carga usa o Anexo III sem depender do fator r", () => {
      expect(das("Transporte intermunicipal e interestadual de carga", 30000)).toBeCloseTo(2580, 2)
    })

    it("sem faturamento o DAS é 0, sem erro de divisão", () => {
      expect(das(SOFTWARE, 0)).toBe(0)
      expect(das(SOFTWARE, 0, 1000)).toBe(0)
    })

    it.each([
      ["sem folha usa o Anexo V", 0, 155], // 1000 x 15,5%
      ["com folha usa o Anexo III", 500, 60], // 1000 x 6%
    ])("faturamento zero com receita na atividade: %s", (_, folha, esperado) => {
      // Resolução CGSN 140/2018, art. 26, § 6º. Sem receita bruta não há CPP, que sozinha levaria ao Anexo III.
      const r = simples([{ atividade: SOFTWARE, receitaMensal: 1000 }], { faturamento: 0, folha })
      expect(calculada(r.simples).ir).toBeCloseTo(esperado, 2)
    })
  })

  it("ramo vetado vira 'Atividade Vetada', e o limite vem antes do veto", () => {
    const atividades = [{ atividade: "Ramo Vetado ao SuperSimples", receitaMensal: 1000 }]
    expect(simples(atividades, { faturamento: 1000 }).simples).toEqual({ vetado: true, motivo: "Atividade Vetada" })
    expect(simples(atividades, { faturamento: 400001 }).simples).toEqual({
      vetado: true,
      motivo: "FATURAMENTO EXCEDE O PERMITIDO              R$ 4.800.000,00 AO ANO",
    })
  })

  it("regime escolhido vetado: DRE!E16 recebe 0 (no Excel, texto ignorado por SUM)", () => {
    const r = simples([{ atividade: "Ramo Vetado ao SuperSimples", receitaMensal: 1000 }], { faturamento: 1000 })
    expect(r.escolhido.vetado).toBe(true)
    expect(r.dre).toEqual({ federais: 0, icms: 0, iss: 0, irpj: 0, csll: 0 })
  })
})

describe("Lucro Real (sintético, ImpostoDetalhado!F23:F31, H23:I24 e TributosReal)", () => {
  const atividades = [{ atividade: "Outros Serviços - Não Vetados", receitaMensal: 1000000 }]
  const real = (custosFixos: number) =>
    calcularTributos(
      financeiro({ tipo: "REAL", atividades }),
      base({ faturamento: 1000000, cds: 100000, custosFixos, parcelaFinanciamento: 50000 }),
    )

  // Comum: TributosPres!E23 = E33 = 0 (sem produtos e sem CMV); CDT = 100000.
  // TributosReal!E15 = max(0, 1000000 x 0,0165 - (custosFixos + 100000) x 0,0165); E25 idem com 0,076.
  // F26 = 1000000 - (custosFixos + 100000 + 50000 + E15 + E25).
  // COFINS = 1000000 x 0,076 = 76000; PIS = 1000000 x 0,0165 = 16500; ISS = 1000000 x 0,05 = 50000.

  it("base acima de R$ 240.001: só o excedente, a 25% e 19%", () => {
    // custosFixos 200000: E15 = 0,0165 x 700000 = 11550; E25 = 0,076 x 700000 = 53200.
    // F26 = 1000000 - 414750 = 585250; F30 = 585250 - 240001 = 345249.
    // IRPJ = 345249 x 0,25 = 86312,25; CSLL = 345249 x 0,19 = 65597,31.
    const r = real(200000)
    const c = calculada(r.real)
    expect(c.ir).toBeCloseTo(86312.25, 2)
    expect(c.csll).toBeCloseTo(65597.31, 2)
    expect(c.cofins).toBeCloseTo(76000, 2)
    expect(c.pis).toBeCloseTo(16500, 2)
    expect(c.iss).toBeCloseTo(50000, 2)
    expect(c.ipi).toBe(0)
    expect(c.icms).toBe(0)
    expect(c.totalImpostos).toBeCloseTo(294409.56, 2)
    expect(r.dre).toEqual({
      federais: expect.closeTo(92500, 2),
      icms: 0,
      iss: expect.closeTo(50000, 2),
      irpj: expect.closeTo(86312.25, 2),
      csll: expect.closeTo(65597.31, 2),
    })
  })

  it("base até a faixa: 15% e 9% sobre a base toda", () => {
    // custosFixos 800000: E15 = 0,0165 x 100000 = 1650; E25 = 0,076 x 100000 = 7600.
    // F26 = 1000000 - 959250 = 40750. IRPJ = 6112,50; CSLL = 3667,50.
    const c = calculada(real(800000).real)
    expect(c.ir).toBeCloseTo(6112.5, 2)
    expect(c.csll).toBeCloseTo(3667.5, 2)
  })

  it("base negativa: IRPJ e CSLL vazios no Excel, 0 no motor; créditos de PIS/COFINS não ficam negativos", () => {
    // custosFixos 1000000: E15 = max(0, 0,0165 x -100000) = 0; E25 = 0. F26 = 1000000 - 1150000 = -150000.
    const c = calculada(real(1000000).real)
    expect(c.ir).toBe(0)
    expect(c.csll).toBe(0)
    expect(c.totalImpostos).toBeCloseTo(142500, 2)
  })
})

// Valores copiados da lei, não do código: LC 123/2006 (redação da LC 155/2016) e LC 214/2025, anexos XVIII a XXII.
describe("repartição da CPP no DAS (anexos I a V da LC 123/2006)", () => {
  const ate5aFaixa = {
    1: [0.415, 0.415, 0.42, 0.42, 0.42],
    2: [0.375, 0.375, 0.375, 0.375, 0.375],
    3: [0.434, 0.434, 0.434, 0.434, 0.434],
    4: [0, 0, 0, 0, 0],
    5: [0.2885, 0.2785, 0.2385, 0.2385, 0.2385],
  }
  const sexta = { 1: 0.421, 2: 0.235, 3: 0.305, 4: 0, 5: 0.295 }
  const sexta2027e2028 = { 1: 0.4234, 2: 0.2359, 3: 0.3058, 4: 0, 5: 0.2958 }

  it.each([
    [2026, sexta], [2027, sexta2027e2028], [2028, sexta2027e2028], [2029, sexta],
    [2030, sexta], [2031, sexta], [2032, sexta], [2033, sexta],
  ])("%i: todas as faixas de todos os anexos", (ano, sextaDoAno) => {
    expect(cppLc123DoAno(ano).reparticao).toEqual({
      1: [...ate5aFaixa[1], sextaDoAno[1]],
      2: [...ate5aFaixa[2], sextaDoAno[2]],
      3: [...ate5aFaixa[3], sextaDoAno[3]],
      4: [...ate5aFaixa[4], sextaDoAno[4]],
      5: [...ate5aFaixa[5], sextaDoAno[5]],
    })
  })

  it("o teto do ISS do Anexo III vale na 5ª faixa, com alíquota efetiva acima de 14,92537%", () => {
    expect(TETO_ISS_ANEXO3).toEqual({ faixa: 4, efetivaAcimaDe: 0.1492537 })
  })
})

describe("ano-calendário", () => {
  const anos = [2026, 2026, 2027]
  const comRegime = (tipo: string) =>
    calcularTributos(
      financeiro({ tipo, atividades: [{ atividade: "Comércio", receitaMensal: 10000 }] }), base({ faturamento: 10000 }), anos,
    )

  it.each(["SIMPLES", "PRESUMIDO", "REAL"])("%s: um valor por mês, e o primeiro é o do DRE", (tipo) => {
    const r = comRegime(tipo)
    expect(r.federaisPorMes).toHaveLength(anos.length)
    expect(r.dre.federais).toBeGreaterThan(0)
    expect(r.federaisPorMes[0]).toBe(r.dre.federais)
  })

  describe("6ª faixa do Simples (LC 214/2025, anexos XVIII a XXII)", () => {
    /** DAS por ano, com receita igual em cada atividade e o pró-labore como única folha. */
    const dasPorAno = (atividades: string[], receitaMensal: number, proLabore: number, anosDoPlano: number[]) =>
      calcularTributos(
        financeiroSchema.parse({
          regimeTributario: { tipo: "SIMPLES", atividades: atividades.map((atividade) => ({ atividade, receitaMensal })) },
          maoDeObra: { proLabore },
        }),
        base({ faturamento: receitaMensal * atividades.length }),
        anosDoPlano,
      ).federaisPorMes

    // RBT12 = 4800000 (6ª faixa). A redução de 0,1 ponto vale 400 por mês; a dedução não muda.
    it.each([
      ["Anexo V", SOFTWARE, 0, 77000, 76600], // 30,5% e 30,4%, menos 540000 / 12
      ["Anexo III", SOFTWARE, 120000, 78000, 77600], // 33% e 32,9%, menos 648000 / 12
      ["Anexo IV", "serviço de vigilância, limpeza ou conservação", 0, 63000, 62600], // 33% e 32,9%, menos 828000 / 12
    ])("%s: redução só em 2027 e 2028", (_, atividade, proLabore, cheio, reduzido) => {
      const das = dasPorAno([atividade], 400000, proLabore, [2026, 2027, 2028, 2029])
      expect(das).toEqual([cheio, reduzido, reduzido, cheio].map((v) => expect.closeTo(v, 2)))
    })

    // RBT12 = 4800000, 28% = 112000. Pró-labore de corte = 112000 - CPP do DAS com o software no Anexo III.
    it.each([
      [2026, [SOFTWARE], 400000, 88210, 78000, 77000], // 78000 x 30,5% = 23790 (corte exato em 88210)
      [2027, [SOFTWARE], 400000, 88270, 77600, 76600], // 77600 x 30,58% = 23730,08
      [2028, [SOFTWARE], 400000, 88270, 77600, 76600],
      [2029, [SOFTWARE], 400000, 88210, 78000, 77000],
      // Software: 200000 x 19,4% x 30,58% = 11865,04. Comércio: 200000 x 11,025% x 42,34% = 9335,97; DAS da planilha 21325.
      [2027, [SOFTWARE, "Comércio"], 200000, 90799, 38800 + 21325, 38300 + 21325],
      // Indústria: 200000 x 14,9% x 23,59% = 7029,82; DAS da planilha 22275.
      [2027, [SOFTWARE, "Indústria"], 200000, 93106, 38800 + 22275, 38300 + 22275],
    ])("%i, %j: a CPP da 6ª faixa segue a repartição do ano no fator r", (ano, atividades, receita, corte, noIII, noV) => {
      expect(dasPorAno(atividades, receita, corte + 0.01, [ano])[0]).toBeCloseTo(noIII, 2)
      expect(dasPorAno(atividades, receita, corte - 1, [ano])[0]).toBeCloseTo(noV, 2)
    })

    // RBT12 = 3600000 (5ª faixa): efetiva 17,51%, 28% = 84000. CPP = 300000 x (17,51% - teto do ISS) x percentual do ano.
    it.each([
      [2028, 59507.92], // (17,51% - 5%) x 65,26% = 24492,08
      [2029, 59750.66], // (17,51% - 4,5%) x 62,13% = 24249,34
      [2030, 59969.76], // (17,51% - 4%) x 59,29% = 24030,24
      [2031, 60173.19], // (17,51% - 3,5%) x 56,69% = 23826,81
      [2032, 60354.5], // (17,51% - 3%) x 54,32% = 23645,50
      [2033, 61201.98], // sem ISS: 17,51% x 43,4% = 22798,02
    ])("5ª faixa do Anexo III em %i: a CPP segue o teto do ISS do ano", (ano, corte) => {
      expect(dasPorAno([SOFTWARE], 300000, corte + 0.1, [ano])[0]).toBeCloseTo(52530, 2)
      expect(dasPorAno([SOFTWARE], 300000, corte - 0.1, [ano])[0]).toBeCloseTo(63825, 2)
    })

    it("atividade com tabela da planilha não muda com o ano", () => {
      // Tab1Com, 5ª linha: 400000 x 14,3% - 87300 / 12. A 6ª linha começa acima do limite do Simples.
      expect(dasPorAno(["Comércio"], 400000, 0, [2026, 2027, 2028, 2029])).toEqual(Array(4).fill(expect.closeTo(49925, 2)))
    })
  })
})

describe("faturamento zero", () => {
  const numeros = (valor: unknown): number[] => {
    if (typeof valor === "number") return [valor]
    if (valor === null || typeof valor !== "object") return []
    return Object.values(valor).flatMap(numeros)
  }

  it("percentual null, sem NaN nem Infinity", () => {
    const r = calcularTributos(financeiro({ tipo: "PRESUMIDO", atividades: [] }), base({}))
    expect(numeros(r).every(Number.isFinite)).toBe(true)
    expect(calculada(r.presumido).percentual).toBeNull()
    expect(calculada(r.real).percentual).toBeNull()
    expect(calculada(r.simples).percentual).toBeNull()
  })

  it("MEI com faturamento zero e ocupação válida: percentual null", () => {
    const f = financeiro({ tipo: "MEI", ocupacao: OCUPACAO_COM, atividades: [] })
    expect(calculada(calcularTributos(f, base({})).mei).percentual).toBeNull()
  })
})
