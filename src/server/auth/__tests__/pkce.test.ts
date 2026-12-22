// @vitest-environment node
import { describe, expect, it } from "vitest"
import { desafioDe, gerarPkce, gerarState } from "../pkce"

describe("pkce", () => {
  it("state tem 64 hex e o challenge confere com o vetor da RFC 7636", () => {
    expect(gerarState()).toMatch(/^[0-9a-f]{64}$/)
    const { verifier, challenge } = gerarPkce()
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/)
    expect(challenge).toBe(desafioDe(verifier))
    expect(desafioDe("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
  })
})
