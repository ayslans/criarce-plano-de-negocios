// @vitest-environment node
import { inspect } from "node:util"
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { PORTFOLIO_PADRAO, STARTUPS_PORTFOLIO } from "@/features/entrada/startups-portfolio"
import { criarDb, type Db } from "@/server/db/cliente"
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

  it("com DATABASE_URL malformada usa a lista padrão e não leva a senha ao log", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://u:senha-sigilosa#1@localhost/app")
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    onTestFinished(() => {
      vi.unstubAllEnvs()
      log.mockRestore()
    })
    expect(await portfolioDaEntrada()).toBe(STARTUPS_PORTFOLIO)
    expect(log).toHaveBeenCalledOnce()
    expect(inspect(log.mock.calls)).not.toContain("sigilosa")
  })

  it("criarDb recusa URL malformada sem levar o valor no erro", () => {
    let erro: unknown
    try {
      criarDb("postgres://u:senha-sigilosa#1@localhost/app")
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(Error)
    expect(inspect(erro)).toContain("DATABASE_URL")
    expect(inspect(erro)).not.toContain("sigilosa")
  })
})
