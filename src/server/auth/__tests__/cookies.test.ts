// @vitest-environment node
import { describe, expect, it } from "vitest"
import { abrir, assinar, lerCookie, montarCookie } from "../cookies"

const segredo = "segredo-de-teste"

describe("cookies", () => {
  it("cookie assinado abre; adulterado, com outro segredo ou após 600 s devolve null", () => {
    const v = assinar({ state: "s", verifier: "v" }, segredo, 0)
    expect(abrir(v, segredo, 599_000)).toEqual({ state: "s", verifier: "v" })
    expect(abrir(v, segredo, 601_000)).toBeNull()
    expect(abrir(v + "x", segredo, 0)).toBeNull()
    expect(abrir(v, "outro-segredo", 0)).toBeNull()
    expect(abrir(null, segredo)).toBeNull()
  })

  it("valor malformado devolve null sem lançar", () => {
    const [dados, assinatura] = assinar({ state: "s", verifier: "v" }, segredo, 0).split(".")
    for (const ruim of ["", ".", "abc", dados, `${dados}.`, `x${dados}.${assinatura}`, `${dados}.${assinatura}.x`, `${dados}.${"é".repeat(43)}`])
      expect(abrir(ruim, segredo, 0)).toBeNull()
  })

  it("montarCookie inclui os atributos e Secure só quando pedido", () => {
    expect(montarCookie("a", "b", { maxAge: 600, path: "/auth/google", seguro: false })).toBe(
      "a=b; Path=/auth/google; Max-Age=600; HttpOnly; SameSite=Lax",
    )
    expect(montarCookie("a", "b", { maxAge: 0, path: "/", seguro: true })).toMatch(/; Secure$/)
  })

  it("lerCookie acha pelo nome exato", () => {
    const request = new Request("http://localhost", { headers: { cookie: "xa=1; a=2=3; b=4" } })
    expect(lerCookie(request, "a")).toBe("2=3")
    expect(lerCookie(request, "c")).toBeNull()
    expect(lerCookie(new Request("http://localhost"), "a")).toBeNull()
  })
})
