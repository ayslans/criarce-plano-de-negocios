import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { salvarPendentes, useAutosave } from "@/features/plano/hooks"
import { planoPadrao } from "@/features/plano/schema"
import { adiarToken, comToken, expirarSessao, pedidoDeToken, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const fetchMock = vi.fn()

function wrapper(client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })) {
  const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return Wrapper
}

const ok = (plano: unknown) => ({ ok: true, status: 200, json: async () => plano })
const falha = { ok: false, status: 500, json: async () => ({}) }

beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  await renovarToken()
  pedidoDeToken.mockClear()
  fetchMock.mockReset()
  usePlanStore.setState(usePlanStore.getInitialState())
  usePlanStore.getState().hidratar(planoPadrao("Teste"))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const editar = (empresa: string) =>
  act(() => usePlanStore.getState().atualizarSecao("capa", { ...usePlanStore.getState().plano!.capa, empresa }))

describe("autosave", () => {
  it("duas edições em 500 ms geram um único PATCH", async () => {
    fetchMock.mockResolvedValue(ok({}))
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })

    editar("A")
    await act(() => vi.advanceTimersByTimeAsync(300))
    editar("AB")
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(fetchMock).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(400))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`/api/plans/${plano.id}/sections/capa`)
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body).empresa).toBe("AB")
    expect(usePlanStore.getState().estadoSalvamento).toBe("salvo")
    expect(usePlanStore.getState().dirty.size).toBe(0)
  })

  it("falha 500 mantém dirty e estado erro; nova edição tenta de novo e salva", async () => {
    fetchMock.mockResolvedValueOnce(falha)
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })

    editar("Primeira")
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(usePlanStore.getState().estadoSalvamento).toBe("erro")
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)

    fetchMock.mockResolvedValueOnce(ok({}))
    editar("Segunda")
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).empresa).toBe("Segunda")
    expect(usePlanStore.getState().estadoSalvamento).toBe("salvo")
    expect(usePlanStore.getState().dirty.size).toBe(0)
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("Segunda")
  })

  it("falha de rede (fetch rejeita) também mantém dirty", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })
    editar("X")
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(usePlanStore.getState().estadoSalvamento).toBe("erro")
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)
  })

  it("409 de quem saiu da equipe: o texto continua na tela, por salvar, e não é reenviado sozinho", async () => {
    const erro = "Você não participa mais desta equipe. O texto não foi gravado."
    fetchMock.mockResolvedValue({ ok: false, status: 409, headers: new Headers(), json: async () => ({ erro, motivo: "fora_da_equipe" }) })
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })

    editar("Texto da equipe")
    await act(() => vi.advanceTimersByTimeAsync(10_000))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(usePlanStore.getState().estadoSalvamento).toBe("erro")
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("Texto da equipe")
  })

  it("401 não navega: estado erro, seção segue dirty e sem repetir o envio", async () => {
    const assign = vi.fn()
    vi.stubGlobal("location", { assign })
    expirarSessao()
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ erro: "Entre para continuar." }) })
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })

    editar("Expirada")
    await act(() => vi.advanceTimersByTimeAsync(10_000))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(usePlanStore.getState().estadoSalvamento).toBe("erro")
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)
    expect(assign).not.toHaveBeenCalled()
  })

  it("token vencido durante 8 horas de suspensão: o autosave renova, grava e a seção sai de dirty", async () => {
    fetchMock.mockResolvedValue(ok({}))
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })

    editar("Antes de suspender")
    // Só o relógio anda: timers param com o computador suspenso.
    vi.setSystemTime(Date.now() + 8 * 60 * 60_000)
    responderToken(200, "token-novo")
    await act(() => vi.advanceTimersByTimeAsync(900))

    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0]
    expect(init.headers.authorization).toBe("Bearer token-novo")
    expect(JSON.parse(init.body).empresa).toBe("Antes de suspender")
    expect(usePlanStore.getState().dirty.size).toBe(0)
  })

  it("edição durante o salvamento não é perdida: continua dirty e salva de novo", async () => {
    let resolver: (v: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (resolver = r)))
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })

    editar("Um")
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(usePlanStore.getState().estadoSalvamento).toBe("salvando")

    editar("Dois")
    fetchMock.mockResolvedValueOnce(ok({}))
    await act(async () => resolver(ok({})))
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)

    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).empresa).toBe("Dois")
    expect(usePlanStore.getState().dirty.size).toBe(0)
  })
})

describe("saída da tela", () => {
  it("desmontar antes de 800 ms envia o PATCH pendente sem keepalive e atualiza o cache", async () => {
    const plano = usePlanStore.getState().plano!
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => ok({ ...plano, capa: JSON.parse(init.body as string) }))
    const client = new QueryClient()
    const { unmount } = renderHook(() => useAutosave(plano.id), { wrapper: wrapper(client) })

    editar("Quase perdida")
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(fetchMock).not.toHaveBeenCalled()
    unmount()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`/api/plans/${plano.id}/sections/capa`)
    expect(init.keepalive).toBe(false)
    expect(JSON.parse(init.body).empresa).toBe("Quase perdida")
    expect(client.getQueryData<typeof plano>(["plan", plano.id])?.capa.empresa).toBe("Quase perdida")
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("beforeunload envia o que está sujo e pede confirmação", async () => {
    fetchMock.mockResolvedValue(ok({ ...usePlanStore.getState().plano }))
    const plano = usePlanStore.getState().plano!
    renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })
    editar("Aba")
    const evento = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(evento)
    expect(evento.defaultPrevented).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(true)
  })

  it("sem edições pendentes nada é enviado ao desmontar", () => {
    const plano = usePlanStore.getState().plano!
    const { unmount } = renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })
    unmount()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("gravação superada por outra mais nova da mesma seção", () => {
  const enviados = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).empresa)
  const estado = () => usePlanStore.getState()
  const abrir = () => renderHook(() => useAutosave(estado().plano!.id), { wrapper: wrapper() })

  // O autosave de v1 fica à espera do token, vencido durante a suspensão.
  async function v1EsperandoToken() {
    const tela = abrir()
    vi.setSystemTime(Date.now() + 8 * 60 * 60_000)
    const chegarToken = adiarToken()
    editar("v1")
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(fetchMock).not.toHaveBeenCalled()
    return { ...tela, chegarToken }
  }

  it("caso A: à espera do token, só a versão da saída do plano é enviada", async () => {
    fetchMock.mockResolvedValue(ok({}))
    const { unmount, chegarToken } = await v1EsperandoToken()
    editar("v2")
    unmount()
    chegarToken()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(enviados()).toEqual(["v2"])
    expect(estado().dirty.size).toBe(0)
    expect(estado().estadoSalvamento).toBe("salvo")
  })

  it("caso B: o 401 atrasado de v1 não a repete depois de v2 salva", async () => {
    let recusar: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (recusar = r))).mockResolvedValue(ok({}))
    const { unmount } = abrir()
    editar("v1")
    await act(() => vi.advanceTimersByTimeAsync(900))
    await renovarToken()
    editar("v2")
    await act(async () => unmount())
    expect(estado().dirty.size).toBe(0)
    recusar({ ok: false, status: 401 })
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(enviados()).toEqual(["v1", "v2"])
    expect(estado().dirty.size).toBe(0)
    expect(estado().estadoSalvamento).toBe("salvo")
  })

  it("salvarPendentes supera o autosave à espera do token e confirma a versão nova", async () => {
    fetchMock.mockResolvedValue(ok({}))
    const { chegarToken } = await v1EsperandoToken()
    editar("v2")
    const saida = salvarPendentes(new QueryClient())
    chegarToken()
    await act(() => saida)
    expect(enviados()).toEqual(["v2"])
    expect(estado().dirty.size).toBe(0)
    expect(estado().estadoSalvamento).toBe("salvo")
  })

  it("salvarPendentes superado pelo autosave não falha: só resolve com a versão nova confirmada", async () => {
    fetchMock.mockResolvedValue(ok({}))
    abrir()
    vi.setSystemTime(Date.now() + 8 * 60 * 60_000)
    const chegarToken = adiarToken()
    editar("v1")
    const saida = salvarPendentes(new QueryClient())
    editar("v2")
    await act(() => vi.advanceTimersByTimeAsync(900))
    chegarToken()
    await act(() => saida)
    expect(new Set(enviados())).toEqual(new Set(["v2"]))
    expect(estado().dirty.size).toBe(0)
    expect(estado().estadoSalvamento).toBe("salvo")
  })

  it("se a versão nova falhar, o texto continua dirty, com erro na tela, e a antiga não é enviada", async () => {
    fetchMock.mockResolvedValue(falha)
    const { unmount, chegarToken } = await v1EsperandoToken()
    editar("v2")
    unmount()
    chegarToken()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(new Set(enviados())).toEqual(new Set(["v2"]))
    expect(estado().dirty.has("capa")).toBe(true)
    expect(estado().estadoSalvamento).toBe("erro")
  })

  it("depois de trocar de plano, a gravação superada não leva o texto do outro plano", async () => {
    fetchMock.mockResolvedValue(ok({}))
    const { unmount, chegarToken } = await v1EsperandoToken()
    const primeiro = estado().plano!.id
    editar("v2")
    unmount()
    act(() => estado().hidratar({ ...planoPadrao("Outro"), id: "outro" }))
    editar("texto do outro plano")
    chegarToken()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`/api/plans/${primeiro}/sections/capa`])
    expect(enviados()).toEqual(["v2"])
  })
})

describe("store", () => {
  it("recalcula resultado a cada atualizarSecao e fica pendente", () => {
    expect(usePlanStore.getState().resultado).not.toBeNull()
    const antes = usePlanStore.getState().resultado
    editar("Z")
    expect(usePlanStore.getState().resultado).not.toBe(antes)
    expect(usePlanStore.getState().estadoSalvamento).toBe("pendente")
  })
})

describe("resposta repetida de uma gravação antiga", () => {
  const T1 = "2030-01-01T00:00:01.000Z"
  const T2 = "2030-01-01T00:00:02.000Z"

  // capa é gravada e a resposta se perde; fofa é gravada; o reenvio da capa recebe a versão de antes da fofa.
  async function capaPerdidaEFofaSalva(client: QueryClient) {
    const base = usePlanStore.getState().plano!
    const antiga = { ...base, atualizadoEm: T1 }
    const nova = { ...base, fofa: { ...base.fofa, forcas: ["Equipe"] }, atualizadoEm: T2 }
    client.setQueryData(["plan", base.id], base)
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(ok(nova)).mockResolvedValue(ok(antiga))
    const tela = renderHook(() => useAutosave(base.id), { wrapper: wrapper(client) })

    editar("Capa")
    await act(() => vi.advanceTimersByTimeAsync(900))
    act(() => usePlanStore.getState().atualizarSecao("fofa", nova.fofa))
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)
    const emCache = () => client.getQueryData<typeof base>(["plan", base.id])!
    return { ...tela, emCache }
  }

  const conferir = (plano: { fofa: { forcas: string[] }; atualizadoEm: string }) => {
    expect(plano.fofa.forcas).toEqual(["Equipe"])
    expect(plano.atualizadoEm).toBe(T2)
  }

  it("ao salvar as pendências, não troca o plano do cache por um mais antigo", async () => {
    const client = new QueryClient()
    const { emCache } = await capaPerdidaEFofaSalva(client)
    await act(() => salvarPendentes(client))
    expect(fetchMock).toHaveBeenCalledTimes(3)
    conferir(emCache())
  })

  it("ao sair da tela, o reenvio não traz de volta a versão antiga", async () => {
    const { emCache, unmount } = await capaPerdidaEFofaSalva(new QueryClient())
    await act(async () => unmount())
    expect(fetchMock).toHaveBeenCalledTimes(3)
    conferir(emCache())
    expect((emCache() as unknown as { capa: { empresa: string } }).capa.empresa).toBe("Capa")
  })

  it("sem plano no cache, a resposta não cria um: a próxima abertura consulta o servidor", async () => {
    const plano = usePlanStore.getState().plano!
    fetchMock.mockResolvedValue(ok({ ...plano, atualizadoEm: T1 }))
    const client = new QueryClient()
    editar("Sem cache")
    await act(() => salvarPendentes(client))
    expect(client.getQueryData(["plan", plano.id])).toBeUndefined()
  })
})
