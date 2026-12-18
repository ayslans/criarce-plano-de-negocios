// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PORTFOLIO_PADRAO, STARTUPS_PORTFOLIO } from "@/features/entrada/startups-portfolio"
import type { Db } from "@/server/db/cliente"
import { startupsPortfolio } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { listarPortfolio, portfolioDaEntrada, semearPortfolio } from "@/server/portfolio"

vi.mock("next/server", () => ({ connection: async () => {} }))

describe("portfólio no banco", () => {
  let db: Db
  beforeEach(async () => {
    db = await criarDbTeste()
  })

  it("semeia as startups padrão e as lista na mesma ordem", async () => {
    expect(await semearPortfolio(db)).toBe(PORTFOLIO_PADRAO.length)
    expect(await listarPortfolio(db)).toEqual(PORTFOLIO_PADRAO)
  })

  it("semear de novo atualiza textos e ordem sem duplicar", async () => {
    await semearPortfolio(db)
    const [primeira, segunda] = PORTFOLIO_PADRAO
    await semearPortfolio(db, [segunda, { ...primeira, descricao: "Nova descrição." }])
    const linhas = await listarPortfolio(db)
    expect(linhas).toHaveLength(PORTFOLIO_PADRAO.length)
    expect(linhas.slice(0, 2)).toEqual([segunda, { ...primeira, descricao: "Nova descrição." }])
  })

  it("recusa arquivo que não seja um nome .webp simples", async () => {
    const [linha] = PORTFOLIO_PADRAO
    for (const arquivo of ["../segredo.webp", "foto.png", "Pasta/foto.webp"]) {
      await expect(db.insert(startupsPortfolio).values({ ...linha, arquivo, ordem: 0 })).rejects.toThrow()
    }
    expect(await listarPortfolio(db)).toEqual([])
  })

  it("sem DATABASE_URL a tela de entrada usa a lista padrão", async () => {
    expect(await portfolioDaEntrada()).toBe(STARTUPS_PORTFOLIO)
  })
})
