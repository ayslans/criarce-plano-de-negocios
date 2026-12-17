import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

export type ValorCelula = number | string | null

export interface Fixture {
  cenario: string
  entradas: Record<string, number | string>
  saidas: Record<string, ValorCelula>
}

export const CENARIOS = ["simples-servicos", "presumido-industria", "mei-comercio"] as const
export type NomeCenario = (typeof CENARIOS)[number]

const PASTA_FIXTURES = fileURLToPath(new URL("../fixtures", import.meta.url))

export const carregarFixture = (cenario: NomeCenario): Fixture =>
  JSON.parse(readFileSync(join(PASTA_FIXTURES, `${cenario}.json`), "utf8")) as Fixture

export function celulas(fixture: Fixture) {
  const bruto = (ref: string): ValorCelula => {
    if (!(ref in fixture.saidas)) throw new Error(`Referência ${ref} ausente na fixture ${fixture.cenario}`)
    return fixture.saidas[ref]
  }

  const num = (ref: string): number => {
    const valor = bruto(ref)
    if (valor === null) return 0
    if (typeof valor === "number") return valor
    throw new Error(`Referência ${ref} na fixture ${fixture.cenario} não é numérica: ${valor}`)
  }

  const texto = (ref: string): string => {
    const valor = bruto(ref)
    return valor === null ? "" : String(valor)
  }

  return { num, texto, bruto }
}
