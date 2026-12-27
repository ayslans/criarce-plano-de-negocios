// @vitest-environment node
import { inspect } from "node:util"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { dadosDaEntrada } from "@/features/entrada/dados-entrada"
import { STARTUPS_PORTFOLIO } from "@/features/entrada/startups-portfolio"

vi.mock("next/server", () => ({ connection: async () => {} }))

const PADRAO = { comEmail: false, startups: STARTUPS_PORTFOLIO }
const startup = { nome: "Nova", segmento: "EDTECH", descricao: "Descrição.", arquivo: "nova.webp" }
const fetchMock = vi.fn()
const log = vi.spyOn(console, "error")
const responder = (corpo: unknown, status = 200) => fetchMock.mockResolvedValue(Response.json(corpo, { status }))

beforeEach(() => {
  vi.stubEnv("AUTH_DESATIVADA", "")
  vi.stubEnv("APP_FRONTEND_URL", "http://localhost:3000/planos")
  vi.stubEnv("API_URL", "http://api:8000/")
  vi.stubGlobal("fetch", fetchMock.mockReset())
  log.mockReset().mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("dadosDaEntrada", () => {
  it("lê a API sem cache e monta o endereço da foto", async () => {
    responder({ comEmail: true, startups: [startup] })
    expect(await dadosDaEntrada()).toEqual({
      comEmail: true,
      startups: [{ nome: "Nova", segmento: "EDTECH", descricao: "Descrição.", foto: "/portfolio/nova.webp" }],
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect([String(url), init.cache]).toEqual(["http://api:8000/api/entrada", "no-store"])
    expect(log).not.toHaveBeenCalled()
  })

  it("lista vazia usa a padrão e mantém o login por e-mail", async () => {
    responder({ comEmail: true, startups: [] })
    expect(await dadosDaEntrada()).toEqual({ ...PADRAO, comEmail: true })
  })

  it.each([
    ["rede fora", () => fetchMock.mockRejectedValue(new TypeError("conteudo-sigiloso"))],
    ["503", () => responder({ erro: "conteudo-sigiloso" }, 503)],
    ["corpo que não é JSON", () => fetchMock.mockResolvedValue(new Response("conteudo-sigiloso"))],
    ["formato inesperado", () => responder({ comEmail: "conteudo-sigiloso", startups: [startup] })],
    ["arquivo com caminho", () => responder({ comEmail: true, startups: [{ ...startup, arquivo: "../conteudo-sigiloso.webp" }] })],
  ])("com %s usa a lista padrão, sem conteúdo no log", async (_caso, preparar) => {
    preparar()
    expect(await dadosDaEntrada()).toEqual(PADRAO)
    expect(log).toHaveBeenCalledOnce()
    expect(inspect(log.mock.calls)).not.toContain("sigiloso")
  })

  it("API que não responde é abandonada em 2 s", async () => {
    const limite = vi.spyOn(AbortSignal, "timeout")
    responder({ comEmail: true, startups: [startup] })
    await dadosDaEntrada()
    expect(limite).toHaveBeenCalledWith(2000)
    expect(fetchMock.mock.calls[0][1].signal).toBe(limite.mock.results[0].value)
    limite.mockRestore()
  })

  it("a demonstração não chama a rede", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    vi.resetModules()
    const demo = await import("@/features/entrada/dados-entrada")
    expect(await demo.dadosDaEntrada()).toEqual(PADRAO)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
