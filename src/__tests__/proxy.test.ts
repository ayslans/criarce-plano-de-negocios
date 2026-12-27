// @vitest-environment node
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { config, proxy } from "@/proxy"

const pedido = (cookie?: string, caminho = "/planos/x") => new NextRequest(`http://localhost${caminho}`, { headers: cookie ? { cookie } : {} })

beforeEach(() => {
  vi.stubEnv("AUTH_DESATIVADA", "")
  vi.stubEnv("APP_FRONTEND_URL", "http://localhost:3000")
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe("proxy", () => {
  it("só cobre as telas de planos, dos documentos, da jornada, da equipe, da administração e do mentor", () => {
    expect(config.matcher).toEqual(["/planos/:path*", "/documentos/:path*", "/jornada/:path*", "/equipe/:path*", "/administracao/:path*", "/mentor/:path*"])
  })

  it("sem cookie de sessão redireciona para /entrar na origem de APP_FRONTEND_URL", () => {
    const resposta = proxy(pedido())
    expect(resposta.status).toBe(307)
    expect(resposta.headers.get("location")).toBe("http://localhost:3000/entrar")
  })

  it.each(["/administracao", "/equipe", "/documentos/plano/enviar"])("sem sessão, %s também leva a /entrar", (caminho) => {
    expect(proxy(pedido(undefined, caminho)).headers.get("location")).toBe("http://localhost:3000/entrar")
  })

  it("sem sessão, /mentor leva à entrada do mentor", () => {
    expect(proxy(pedido(undefined, "/mentor")).headers.get("location")).toBe("http://localhost:3000/entrar/mentor")
  })

  it("com o cookie segue adiante", () => {
    expect(proxy(pedido("criarce_sessao=abc")).headers.get("x-middleware-next")).toBe("1")
  })

  it("em https só vale o cookie com o prefixo __Host-", () => {
    vi.stubEnv("APP_FRONTEND_URL", "https://exemplo.com")
    expect(proxy(pedido("criarce_sessao=abc")).status).toBe(307)
    expect(proxy(pedido("__Host-criarce_sessao=abc")).headers.get("x-middleware-next")).toBe("1")
  })

  it("com o login desativado segue adiante", () => {
    vi.stubEnv("AUTH_DESATIVADA", "1")
    expect(proxy(pedido()).headers.get("x-middleware-next")).toBe("1")
  })
})
