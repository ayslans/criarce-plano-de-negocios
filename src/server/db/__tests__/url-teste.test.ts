// @vitest-environment node
import { describe, expect, it } from "vitest"
import { validarUrlTeste } from "../cliente"

const app = "postgres://criarce:criarce@localhost:5432/criarce"

describe("validarUrlTeste", () => {
  it("recusa banco sem sufixo _test", () => {
    expect(() => validarUrlTeste(app, undefined)).toThrow(/_test/)
  })

  it("recusa URL igual à DATABASE_URL", () => {
    const igual = "postgres://criarce:criarce@localhost:5432/criarce_test"
    expect(() => validarUrlTeste(igual, igual)).toThrow(/diferente de DATABASE_URL/)
  })

  it("aceita criarce_test", () => {
    expect(() => validarUrlTeste("postgres://criarce:criarce@localhost:5432/criarce_test", app)).not.toThrow()
  })
})
