import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { adiarToken, comToken, expirarSessao, pedidoDeToken, responderToken } from "@/lib/__tests__/com-token"

const MINUTO = 60_000
const fetchMock = vi.fn()
let api: typeof import("@/lib/api")

const resposta = (status: number) => ({ ok: status < 400, status })
const autorizacoes = () => fetchMock.mock.calls.map(([, init]) => init?.headers?.authorization)
const mudarVisibilidade = (estado: DocumentVisibilityState) => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(estado)
  document.dispatchEvent(new Event("visibilitychange"))
}

beforeEach(async () => {
  vi.useFakeTimers()
  // O token vive no módulo: cada teste começa sem ele.
  vi.resetModules()
  api = await import("@/lib/api")
  pedidoDeToken.mockClear()
  responderToken(200)
  fetchMock.mockReset().mockImplementation(async () => resposta(200))
  vi.stubGlobal("fetch", comToken(fetchMock))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("fetchApi", () => {
  it("pede o token uma vez e o envia em todos os pedidos", async () => {
    await Promise.all([api.fetchApi("/api/plans"), api.fetchApi("/api/plans/p1")])
    await api.fetchApi("/api/plans")
    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
    expect(autorizacoes()).toEqual(Array(3).fill("Bearer token-1"))
  })

  it("cinco pedidos com 401 simultâneo geram uma renovação e uma repetição cada", async () => {
    await api.renovarToken()
    responderToken(200, "token-2")
    fetchMock.mockImplementation(async (_url, init) => resposta(init.headers.authorization === "Bearer token-2" ? 200 : 401))
    const respostas = await Promise.all([1, 2, 3, 4, 5].map((n) => api.fetchApi(`/api/plans/${n}`)))
    expect(respostas.map((r) => r.status)).toEqual(Array(5).fill(200))
    expect(pedidoDeToken).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledTimes(10)
  })

  it("401 que chega depois da renovação repete com o token novo, sem renovar outra vez", async () => {
    await api.renovarToken()
    let recusar: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (recusar = r)))
    const lento = api.fetchApi("/api/plans")
    responderToken(200, "token-2")
    await api.renovarToken()
    recusar(resposta(401))
    expect((await lento).status).toBe(200)
    expect(autorizacoes()).toEqual(["Bearer token-1", "Bearer token-2"])
    expect(pedidoDeToken).toHaveBeenCalledTimes(2)
  })

  it("a repetição leva a mesma idempotency-key e o mesmo corpo", async () => {
    fetchMock.mockResolvedValueOnce(resposta(401))
    await api.fetchApi("/api/plans/p1/sections/capa", { method: "PATCH", headers: { "idempotency-key": "chave" }, body: "{}" })
    const [primeiro, segundo] = fetchMock.mock.calls
    expect(segundo).toEqual(primeiro)
    expect(segundo[1]).toMatchObject({ method: "PATCH", headers: { "idempotency-key": "chave" }, body: "{}" })
  })

  it("segundo 401 lança SessaoExpiradaError, sem terceira tentativa", async () => {
    fetchMock.mockImplementation(async () => resposta(401))
    await expect(api.fetchApi("/api/plans")).rejects.toBeInstanceOf(api.SessaoExpiradaError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("401 em /auth/token lança SessaoExpiradaError sem enviar o pedido", async () => {
    expirarSessao()
    await expect(api.fetchApi("/api/plans")).rejects.toBeInstanceOf(api.SessaoExpiradaError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ["falha de rede", () => pedidoDeToken.mockRejectedValueOnce(new TypeError("Failed to fetch"))],
    ["403", () => responderToken(403)],
    ["503", () => responderToken(503)],
  ])("%s em /auth/token não é sessão expirada, e o próximo pedido tenta de novo", async (_caso, preparar) => {
    preparar()
    const erro = await api.fetchApi("/api/plans").catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(Error)
    expect(erro).not.toBeInstanceOf(api.SessaoExpiradaError)
    responderToken(200)
    expect((await api.fetchApi("/api/plans")).status).toBe(200)
  })

  it("/auth/token sem resposta é abandonado em 10 s, como falha comum, e o próximo pedido tenta de novo", async () => {
    const controle = new AbortController()
    const limite = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controle.signal)
    pedidoDeToken.mockImplementationOnce(
      (init) => new Promise((_, recusar) => init?.signal?.addEventListener("abort", () => recusar(new DOMException("Tempo esgotado", "TimeoutError")))),
    )
    const envio = api.fetchApi("/api/plans").catch((e: unknown) => e)
    expect(limite).toHaveBeenCalledWith(10_000)
    controle.abort()
    expect(await envio).toMatchObject({ name: "TimeoutError" })
    expect((await api.fetchApi("/api/plans")).status).toBe(200)
  })

  it("204 em /auth/token segue sem Authorization", async () => {
    responderToken(204)
    await api.fetchApi("/api/plans")
    await api.fetchApi("/api/plans")
    expect(autorizacoes()).toEqual([undefined, undefined])
    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
  })

  it("com token válido, o envio com keepalive chama fetch de forma síncrona", async () => {
    await api.renovarToken()
    // Mesmo com uma renovação em voo: o token atual ainda serve.
    const concluir = adiarToken()
    const renovacao = api.renovarToken()
    const envio = api.fetchApi("/api/plans/p1/sections/capa", { method: "PATCH", keepalive: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(true)
    concluir()
    await Promise.all([renovacao, envio])
  })

  it("token vencido pelo relógio é renovado antes do envio, contando do pedido e não da resposta", async () => {
    const concluir = adiarToken()
    const renovacao = api.renovarToken()
    vi.setSystemTime(Date.now() + 9 * MINUTO)
    concluir()
    await renovacao
    vi.setSystemTime(Date.now() + MINUTO)
    await api.fetchApi("/api/plans")
    expect(pedidoDeToken).toHaveBeenCalledTimes(2)
    expect(autorizacoes()).toEqual(["Bearer token-1"])
  })

  it("o token não aparece em localStorage nem em sessionStorage", async () => {
    const gravar = vi.spyOn(Storage.prototype, "setItem")
    await api.fetchApi("/api/plans")
    expect(gravar).not.toHaveBeenCalled()
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0])
  })
})

describe("postarApi", () => {
  it("aceita a resposta sem corpo", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    await expect(api.postarApi("/api/equipe/sair", { equipe: "e-1" })).resolves.toBeUndefined()
  })

  it("lê o corpo nas outras", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: "e-1" }, { status: 201 }))
    await expect(api.postarApi("/api/equipe")).resolves.toEqual({ id: "e-1" })
  })
})

describe("conta da página", () => {
  const vencer = () => vi.setSystemTime(Date.now() + 10 * MINUTO)

  beforeEach(async () => {
    responderToken(200, "token-a", "conta-a")
    await api.renovarToken()
  })

  it("a mesma conta renova", async () => {
    vencer()
    responderToken(200, "token-a2", "conta-a")
    await api.fetchApi("/api/plans")
    expect(autorizacoes()).toEqual(["Bearer token-a2"])
  })

  it("com o token vencido, outra conta é recusada em pedidos simultâneos e nas novas tentativas, e nada sai", async () => {
    vencer()
    responderToken(200, "token-b", "conta-b")
    const falhas = await Promise.allSettled([1, 2, 3].map((n) => api.fetchApi(`/api/plans/${n}`)))
    for (const falha of falhas) expect(falha).toMatchObject({ status: "rejected", reason: expect.any(api.SessaoExpiradaError) })
    await expect(api.fetchApi("/api/plans")).rejects.toBeInstanceOf(api.SessaoExpiradaError)
    expect(pedidoDeToken).toHaveBeenCalledTimes(3)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("com a sessão encerrada antes de o token vencer, o 401 não é repetido com a outra conta", async () => {
    responderToken(200, "token-b", "conta-b")
    fetchMock.mockImplementation(async () => resposta(401))
    const falhas = await Promise.allSettled([1, 2].map((n) => api.fetchApi(`/api/plans/${n}`)))
    for (const falha of falhas) expect(falha).toMatchObject({ status: "rejected", reason: expect.any(api.SessaoExpiradaError) })
    await expect(api.fetchApi("/api/plans")).rejects.toBeInstanceOf(api.SessaoExpiradaError)
    expect(autorizacoes()).toEqual(Array(3).fill("Bearer token-a"))
  })

  it("voltar à conta original funciona", async () => {
    vencer()
    responderToken(200, "token-b", "conta-b")
    await expect(api.fetchApi("/api/plans")).rejects.toBeInstanceOf(api.SessaoExpiradaError)
    responderToken(200, "token-a2", "conta-a")
    expect((await api.fetchApi("/api/plans")).status).toBe(200)
    expect(autorizacoes()).toEqual(["Bearer token-a2"])
  })

  it("resposta sem conta é aceita e não apaga a conta guardada", async () => {
    vencer()
    responderToken(200, "token-sem-conta")
    await api.fetchApi("/api/plans")
    expect(autorizacoes()).toEqual(["Bearer token-sem-conta"])
    vencer()
    responderToken(200, "token-b", "conta-b")
    await expect(api.fetchApi("/api/plans")).rejects.toBeInstanceOf(api.SessaoExpiradaError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("manterToken", () => {
  it("renova um minuto antes de vencer e ao voltar para a aba", async () => {
    await api.renovarToken()
    const parar = api.manterToken()
    await vi.advanceTimersByTimeAsync(9 * MINUTO - 1)
    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(pedidoDeToken).toHaveBeenCalledTimes(2)

    mudarVisibilidade("hidden")
    expect(pedidoDeToken).toHaveBeenCalledTimes(2)
    mudarVisibilidade("visible")
    expect(pedidoDeToken).toHaveBeenCalledTimes(3)
    // A volta reagenda: fica um só timer, contado do token novo.
    await vi.advanceTimersByTimeAsync(9 * MINUTO)
    expect(pedidoDeToken).toHaveBeenCalledTimes(4)
    parar()
  })

  it("renovação que falha mantém o token válido e tenta de novo em um minuto", async () => {
    await api.renovarToken()
    const parar = api.manterToken()
    responderToken(503)
    await vi.advanceTimersByTimeAsync(9 * MINUTO)
    expect(pedidoDeToken).toHaveBeenCalledTimes(2)
    await api.fetchApi("/api/plans")
    expect(autorizacoes()).toEqual(["Bearer token-1"])
    expect(pedidoDeToken).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(MINUTO)
    expect(pedidoDeToken).toHaveBeenCalledTimes(3)
    parar()
  })

  it("ao desmontar para de renovar, mesmo com uma renovação em voo", async () => {
    const concluir = adiarToken()
    const parar = api.manterToken()
    await vi.advanceTimersByTimeAsync(0)
    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
    parar()
    concluir()
    await vi.advanceTimersByTimeAsync(60 * MINUTO)
    mudarVisibilidade("visible")
    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
