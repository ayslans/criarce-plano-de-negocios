// @vitest-environment node
import { describe, expect, it } from "vitest"
import { abrir, assinar, lerCookie, montarCookie, nomeDoCookie } from "../cookies"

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

  it("em https os nomes levam o prefixo __Host-", () => {
    expect([nomeDoCookie("sessao", false), nomeDoCookie("oauth", false)]).toEqual(["criarce_sessao", "criarce_oauth"])
    expect([nomeDoCookie("sessao", true), nomeDoCookie("oauth", true)]).toEqual(["__Host-criarce_sessao", "__Host-criarce_oauth"])
  })

  it("montarCookie usa Path=/ e Secure só quando pedido", () => {
    expect(montarCookie("oauth", "b", { maxAge: 600, seguro: false })).toBe("criarce_oauth=b; Path=/; Max-Age=600; HttpOnly; SameSite=Lax")
    expect(montarCookie("sessao", "b", { maxAge: 0, seguro: true })).toBe("__Host-criarce_sessao=b; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure")
  })

  it("lerCookie acha pelo nome exato", () => {
    const request = new Request("http://localhost", { headers: { cookie: "xcriarce_sessao=1; criarce_sessao=2=3; b=4" } })
    expect(lerCookie(request, "sessao", false)).toBe("2=3")
    expect(lerCookie(request, "oauth", false)).toBeNull()
    expect(lerCookie(request, "sessao", true)).toBeNull()
    expect(lerCookie(new Request("http://localhost"), "sessao", false)).toBeNull()
  })

  it("lerCookie só descarta espaço e tab: outro caractere faz parte do nome e escaparia do `__Host-`", () => {
    const ler = (cookie: string) => lerCookie(new Request("https://localhost", { headers: { cookie } }), "sessao", true)
    expect(ler("a=1;\u00a0__Host-criarce_sessao=plantado")).toBeNull()
    expect(ler("__Host-criarce_sessao=legitimo; \u00a0__Host-criarce_sessao=plantado")).toBe("legitimo")
    expect(ler("a=1; \t__Host-criarce_sessao=legitimo \t; b=2")).toBe("legitimo")
  })

  it("lerCookie recusa o nome repetido, sinal de cookie plantado", () => {
    const request = new Request("http://localhost", { headers: { cookie: "criarce_sessao=do-atacante; criarce_sessao=da-vitima" } })
    expect(lerCookie(request, "sessao", false)).toBeNull()
  })
})
