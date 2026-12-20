// @vitest-environment node
import { describe, expect, it } from "vitest"
import { regimeTributarioSchema } from "@/features/financeiro/schema"
import { planoPadrao } from "@/features/plano/schema"
import { aliquotaEncargosMaoDeObra, calcularPessoal } from "../encargos"
import { flagsRegime } from "../tabelas/atividades"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

describe.each(CENARIOS)("encargos e pessoal (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const f = financeiroDeCelulas(fixture)
  const r = calcularPessoal(f)

  it("aliquota de encargos (MaodeObra!E9)", () => expect(aliquotaEncargosMaoDeObra(f)).toBeCloseTo(num("MaodeObra!E9"), 4))
  it("total de mao de obra com encargos (MaodeObra!G21)", () => expect(r.totalMaoDeObra).toBeCloseTo(num("MaodeObra!G21"), 2))
  it("folha sem encargos (Folha)", () => expect(r.folha).toBeCloseTo(num("Folha"), 2))
  it("encargos (MaodeObra!F21)", () => expect(r.encargos).toBeCloseTo(num("MaodeObra!F21"), 2))
  it("pro-labore com INSS (CustoFixo!D10 e ProLabore)", () => {
    expect(r.proLaboreComInss).toBeCloseTo(num("CustoFixo!D10"), 2)
    expect(r.proLaboreComInss).toBeCloseTo(num("ProLabore"), 2)
  })
  it("pro-labore bruto (MaodeObra!C25)", () => expect(r.proLabore).toBeCloseTo(fixture.entradas["MaodeObra!C25"] as number, 2))
})

describe.each(CENARIOS)("flags do regime (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { texto } = celulas(fixture)
  const flags = flagsRegime(financeiroDeCelulas(fixture))
  const esperado = (nome: string) => texto(nome) === "V"

  it("reproduz Aliquotas!O36:O47", () => {
    expect(flags).toEqual({
      esimples: esperado("Esimples"),
      eei: esperado("EEI"),
      epresumido: esperado("Epresumido"),
      ereal: esperado("Ereal"),
      eanexo3: esperado("Eanexo3"),
      eanexo4: esperado("Eanexo4"),
      eanexo5: esperado("Eanexo5"),
      eind: esperado("Eind"),
      ecom: esperado("Ecom"),
      evetado: esperado("EVETADO"),
    })
  })
})

describe("encargos (casos sinteticos)", () => {
  const base = () => planoPadrao("x").financeiro

  it("plano padrao zera pessoal; aliquota do Simples anexos I a III", () => {
    expect(calcularPessoal(base())).toEqual({ folha: 0, encargos: 0, totalMaoDeObra: 0, proLabore: 0, proLaboreComInss: 0 })
    expect(aliquotaEncargosMaoDeObra(base())).toBeCloseTo(0.3754, 4) // Calculo Encargos!C75
  })

  it("Simples com anexo IV usa Calculo Encargos!C112", () => {
    const f = base()
    f.regimeTributario = { tipo: "SIMPLES", atividades: [{ atividade: "construção de imóveis e obras de engenharia em geral, inclusive sob a forma de subempreitada", receitaMensal: 1000 }] }
    expect(aliquotaEncargosMaoDeObra(f)).toBeCloseTo(0.6054, 4)
  })

  it("anexo V da planilha no Simples não soma INSS patronal (já está no DAS); vigilância, do anexo IV, soma", () => {
    const f = base()
    f.regimeTributario = { tipo: "SIMPLES", atividades: [{ atividade: "licenciamento ou cessão de direito de uso de programas de computação", receitaMensal: 1000 }] }
    expect(aliquotaEncargosMaoDeObra(f)).toBeCloseTo(0.3754, 4)
    f.regimeTributario.atividades[0].atividade = "serviço de vigilância, limpeza ou conservação"
    expect(aliquotaEncargosMaoDeObra(f)).toBeCloseTo(0.6054, 4)
  })

  it("Real usa Calculo Encargos!C39", () => {
    const f = base()
    f.regimeTributario = regimeTributarioSchema.parse({ tipo: "REAL" })
    expect(aliquotaEncargosMaoDeObra(f)).toBeCloseTo(0.6634, 4)
  })

  it("aliquota manual (ALIQUOTAMO) vence o regime; zero manual cai no regime", () => {
    const f = base()
    f.maoDeObra.aliquotaEncargos = 0.5
    expect(aliquotaEncargosMaoDeObra(f)).toBe(0.5)
    f.maoDeObra.aliquotaEncargos = 0
    expect(aliquotaEncargosMaoDeObra(f)).toBeCloseTo(0.3754, 4)
  })
})
