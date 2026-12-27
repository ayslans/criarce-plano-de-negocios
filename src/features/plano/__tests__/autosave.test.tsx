import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { manterMeuTexto, salvarPendentes, useAutosave, usePlano, verTextoSalvo, voltarAoMeuTexto } from "@/features/plano/hooks"
import { planoPadrao } from "@/features/plano/schema"
import { adiarToken, comToken, expirarSessao, pedidoDeToken, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { situacaoNaTela, usePlanStore } from "@/stores/usePlanStore"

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
  it("desmontar antes de 800 ms envia o PATCH pendente sem keepalive, e o texto continua na store", async () => {
    const plano = usePlanStore.getState().plano!
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => ok({ ...plano, capa: JSON.parse(init.body as string) }))
    const { unmount } = renderHook(() => useAutosave(plano.id), { wrapper: wrapper() })

    editar("Quase perdida")
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(fetchMock).not.toHaveBeenCalled()
    unmount()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`/api/plans/${plano.id}/sections/capa`)
    expect(init.keepalive).toBe(false)
    expect(JSON.parse(init.body).empresa).toBe("Quase perdida")
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("Quase perdida")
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
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("Capa")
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

describe("edição simultânea", () => {
  const DOC = "00000000-0000-4000-8000-000000000001"
  const estado = () => usePlanStore.getState()
  const versao = (n: number, doc = DOC) => ({ "Plano-Versao": `${doc}.${n}` })
  const comVersao = (plano: unknown, n: number, doc?: string) => ({ ...ok(plano), headers: new Headers(versao(n, doc)) })
  const recusa = (motivo: string) => ({ ok: false, status: 409, headers: new Headers(), json: async () => ({ erro: "Recusado.", motivo }) })
  const semRede = () => Promise.reject(new TypeError("Failed to fetch"))
  const envios = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([url, init]) => ({ secao: url.split("/").at(-1), base: init.headers["plano-base"], pendentes: init.headers["plano-pendentes"], chave: init.headers["idempotency-key"], dados: JSON.parse(init.body) }))
  const espera = (ms = 900) => act(() => vi.advanceTimersByTimeAsync(ms))
  const editarFofa = (forca: string) => act(() => estado().atualizarSecao("fofa", { ...estado().plano!.fofa, forcas: [forca] }))
  const aberto = () => ({ ...planoPadrao("Teste"), id: "p1" })

  function abrir(client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })) {
    act(() => estado().hidratar({ ...aberto(), versao: `${DOC}.1` }))
    return { client, ...renderHook(() => useAutosave("p1"), { wrapper: wrapper(client) }) }
  }
  async function emConflito(client?: QueryClient) {
    const tela = abrir(client)
    fetchMock.mockResolvedValueOnce(recusa("secao_alterada"))
    editar("Meu texto")
    await espera()
    fetchMock.mockClear()
    return tela
  }
  const doColega = (n = 5) => comVersao({ ...aberto(), capa: { ...aberto().capa, empresa: "Texto do colega" } }, n)

  it("colega_muda_b_enquanto_gravo_a_e_minha_b_antiga_e_enviada_com_a_base_antiga", async () => {
    abrir()
    const plano = estado().plano!
    // A resposta da capa já traz a FOFA do colega, na versão 3.
    fetchMock.mockResolvedValueOnce(comVersao({ ...plano, fofa: { ...plano.fofa, forcas: ["Do colega"] } }, 3))
    editar("A")
    await espera()
    fetchMock.mockResolvedValueOnce(recusa("secao_alterada"))
    editarFofa("Minha")
    await espera()

    expect(envios().map(({ secao, base }) => [secao, base])).toEqual([["capa", `${DOC}.1`], ["fofa", `${DOC}.1`]])
    expect(estado().bases).toMatchObject({ capa: `${DOC}.3`, fofa: `${DOC}.1` })
    expect(estado().conflitos).toEqual({ fofa: { motivo: "secao_alterada" } })
    expect(estado().plano?.fofa.forcas).toEqual(["Minha"])
  })

  it("resposta_perdida_e_nova_edicao_enviam_a_chave_pendente", async () => {
    abrir()
    fetchMock.mockImplementationOnce(semRede).mockResolvedValueOnce(comVersao(aberto(), 3))
    editar("A")
    await espera()
    editar("AB")
    await espera()
    const [perdida, nova] = envios()
    expect(nova).toMatchObject({ base: `${DOC}.1`, pendentes: perdida.chave })
    expect(estado().bases.capa).toBe(`${DOC}.3`)
  })

  it("releitura com uma seção por salvar não solta a chave pendente dela", async () => {
    const { client } = abrir()
    fetchMock.mockImplementationOnce(semRede).mockResolvedValueOnce(comVersao(aberto(), 2)).mockResolvedValueOnce(comVersao(aberto(), 3))
    editar("A")
    await espera()
    renderHook(() => usePlano("p1"), { wrapper: wrapper(client) })
    await espera(0)
    editar("AB")
    await espera()
    const [perdida, nova] = envios()
    expect(nova.pendentes).toBe(perdida.chave)
  })

  it("uma resposta atrasada não leva a base para trás", async () => {
    abrir()
    let chegar: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (chegar = r))).mockResolvedValueOnce(comVersao(aberto(), 3))
    editar("v1")
    await espera()
    editar("v2")
    await act(() => salvarPendentes(new QueryClient()))
    expect(estado().bases.capa).toBe(`${DOC}.3`)
    await act(async () => chegar(comVersao(aberto(), 2)))
    expect(estado().bases.capa).toBe(`${DOC}.3`)
  })

  it("seção em conflito: nova edição fica local, as outras seguem gravando, e nada a reenvia", async () => {
    const { unmount } = await emConflito()
    fetchMock.mockImplementation(async () => comVersao(estado().plano, 7))
    editar("Meu texto maior")
    editarFofa("Minha")
    await espera(5000)
    window.dispatchEvent(new Event("beforeunload", { cancelable: true }))
    unmount()
    expect(envios().map(({ secao }) => secao)).toEqual(["fofa"])
    expect([...estado().dirty]).toEqual(["capa"])
    expect(estado().plano?.capa.empresa).toBe("Meu texto maior")
    expect(situacaoNaTela(estado())).toBe("conflito")
  })

  it("fechar a aba com conflito pede confirmação e não envia a seção", async () => {
    await emConflito()
    const evento = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(evento)
    expect(evento.defaultPrevented).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("ao fechar, a gravação com keepalive leva a base e as pendentes", async () => {
    abrir()
    fetchMock.mockImplementation(semRede)
    editar("A")
    await espera()
    editar("AB")
    window.dispatchEvent(new Event("beforeunload", { cancelable: true }))
    expect(envios()[1]).toMatchObject({ base: `${DOC}.1`, pendentes: envios()[0].chave })
    expect(fetchMock.mock.calls[1][1].keepalive).toBe(true)
    await espera(0)
  })

  it("salvarPendentes falha com conflito aberto, sem enviar nada", async () => {
    const { client } = await emConflito()
    await expect(salvarPendentes(client)).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(estado().dirty.has("capa")).toBe(true)
  })

  it("salvarPendentes que descobre o conflito para e o registra", async () => {
    abrir()
    fetchMock.mockResolvedValue(recusa("secao_alterada"))
    editar("Meu texto")
    await expect(salvarPendentes(new QueryClient())).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(estado().conflitos.capa).toEqual({ motivo: "secao_alterada" })
  })

  it("Manter o meu lê só para obter a base nova e grava o que está na tela, com a edição feita durante a leitura", async () => {
    const { client } = await emConflito()
    let chegar: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (chegar = r))).mockResolvedValueOnce(comVersao(aberto(), 6))
    const escolha = manterMeuTexto(client, "p1", "capa")
    editar("Meu texto maior")
    chegar(doColega())
    await act(() => escolha)
    await espera(0)
    expect(envios()).toMatchObject([{ secao: "capa", base: `${DOC}.5`, dados: { empresa: "Meu texto maior" } }])
    expect(estado()).toMatchObject({ conflitos: {}, bases: { capa: `${DOC}.6`, fofa: `${DOC}.1` }, estadoSalvamento: "salvo" })
    expect(estado().dirty.size).toBe(0)
  })

  it("Manter o meu recusado outra vez volta ao conflito, com o texto na tela", async () => {
    const { client } = await emConflito()
    fetchMock.mockResolvedValueOnce(doColega()).mockResolvedValueOnce(recusa("secao_alterada"))
    await act(() => manterMeuTexto(client, "p1", "capa"))
    await espera(0)
    expect(estado().conflitos.capa).toEqual({ motivo: "secao_alterada" })
    expect(estado().plano?.capa.empresa).toBe("Meu texto")
    expect([...estado().dirty]).toEqual(["capa"])
  })

  it("Ver e voltar devolve o próprio texto; Usar só descarta o meu nesse momento", async () => {
    const { client } = await emConflito()
    fetchMock.mockResolvedValueOnce(doColega())
    await act(() => verTextoSalvo(client, "p1", "capa"))
    expect(estado().plano?.capa.empresa).toBe("Texto do colega")
    expect(estado().conflitos.capa?.meu).toMatchObject({ empresa: "Meu texto" })
    expect(estado().dirty.has("capa")).toBe(true)

    // Com o texto salvo na tela, nada escreve na seção nem a envia.
    editar("Digitado no texto do colega")
    await espera(5000)
    expect(estado().plano?.capa.empresa).toBe("Texto do colega")
    expect(envios()).toEqual([])

    act(() => voltarAoMeuTexto("capa"))
    expect(estado().plano?.capa.empresa).toBe("Meu texto")
    expect(estado().conflitos.capa?.motivo).toBe("secao_alterada")

    fetchMock.mockResolvedValueOnce(doColega(6))
    await act(() => verTextoSalvo(client, "p1", "capa"))
    act(() => estado().usarSalvo("capa"))
    await espera(5000)
    expect(estado()).toMatchObject({ conflitos: {}, bases: { capa: `${DOC}.6` }, estadoSalvamento: "salvo" })
    expect(estado().plano?.capa.empresa).toBe("Texto do colega")
    expect(estado().dirty.size).toBe(0)
    expect(envios()).toEqual([])
  })

  it.each([
    ["Ver", verTextoSalvo],
    ["Manter", manterMeuTexto],
  ])("%s com a releitura sem rede mantém o conflito e o texto", async (_, escolher) => {
    const { client } = await emConflito()
    fetchMock.mockImplementationOnce(semRede)
    await expect(escolher(client, "p1", "capa")).rejects.toThrow()
    expect(estado().conflitos.capa).toEqual({ motivo: "secao_alterada" })
    expect(estado().plano?.capa.empresa).toBe("Meu texto")
    expect(envios()).toEqual([])
  })

  const OUTRO = "00000000-0000-4000-8000-000000000002"
  const doOutro = () => comVersao({ ...aberto(), capa: { ...aberto().capa, empresa: "Texto do colega" } }, 9, OUTRO)
  const ausente = () => ({ ok: false, status: 404, headers: new Headers(), json: async () => ({ erro: "Plano não encontrado." }) })

  it.each([
    ["Ver", "outro_documento", verTextoSalvo, doOutro],
    ["Manter", "outro_documento", manterMeuTexto, doOutro],
    ["Ver", "fora_da_equipe", verTextoSalvo, ausente],
    ["Manter", "fora_da_equipe", manterMeuTexto, ausente],
  ])("%s sem o mesmo documento na releitura: o servidor decide, com a base antiga (%s)", async (_, motivo, escolher, leitura) => {
    const { client } = await emConflito()
    fetchMock.mockResolvedValueOnce(leitura()).mockResolvedValueOnce(recusa(motivo))
    await act(() => escolher(client, "p1", "capa"))
    await espera(5000)
    expect(envios()).toMatchObject([{ secao: "capa", base: `${DOC}.1`, dados: { empresa: "Meu texto" } }])
    expect(estado().conflitos.capa).toEqual({ motivo })
    expect(estado().plano?.capa.empresa).toBe("Meu texto")
    expect([...estado().dirty]).toEqual(["capa"])
  })

  it("o documento da pessoa passou para a equipe: a escolha continua com a versão lida", async () => {
    const { client } = await emConflito()
    fetchMock.mockResolvedValueOnce(doOutro()).mockResolvedValueOnce(recusa("secao_alterada"))
    await act(() => verTextoSalvo(client, "p1", "capa"))
    expect(estado().plano?.capa.empresa).toBe("Texto do colega")
    expect(estado()).toMatchObject({ bases: { capa: `${OUTRO}.9` }, conflitos: { capa: { motivo: "secao_alterada", meu: { empresa: "Meu texto" } } } })

    act(() => voltarAoMeuTexto("capa"))
    fetchMock.mockResolvedValueOnce(doOutro()).mockResolvedValueOnce(comVersao(aberto(), 10, OUTRO))
    await act(() => manterMeuTexto(client, "p1", "capa"))
    await espera(0)
    expect(envios().at(-1)).toMatchObject({ base: `${OUTRO}.9`, dados: { empresa: "Meu texto" } })
    expect(estado()).toMatchObject({ conflitos: {}, estadoSalvamento: "salvo" })
  })

  it("se o reenvio com a base antiga grava, não há mais o que escolher, e a edição feita durante ele também é gravada", async () => {
    const { client } = await emConflito()
    let chegar: (r: unknown) => void = () => {}
    fetchMock
      .mockResolvedValueOnce(doOutro())
      .mockImplementationOnce(() => new Promise((r) => (chegar = r)))
      .mockResolvedValueOnce(comVersao(aberto(), 11, OUTRO))
    const escolha = verTextoSalvo(client, "p1", "capa")
    await espera(0)
    editar("Meu texto maior")
    await espera()
    chegar(comVersao(aberto(), 10, OUTRO))
    await act(() => escolha)
    await espera()
    expect(envios().map(({ base, dados }) => [base, dados.empresa])).toEqual([
      [`${DOC}.1`, "Meu texto"],
      [`${OUTRO}.10`, "Meu texto maior"],
    ])
    expect(estado()).toMatchObject({ conflitos: {}, estadoSalvamento: "salvo", plano: { capa: { empresa: "Meu texto maior" } } })
  })

  it("sem o plano na releitura nem no reenvio, o conflito e o texto ficam", async () => {
    const { client } = await emConflito()
    fetchMock.mockResolvedValueOnce(ausente()).mockResolvedValueOnce(ausente())
    await expect(verTextoSalvo(client, "p1", "capa")).rejects.toThrow()
    expect(envios()).toHaveLength(1)
    expect(estado().conflitos.capa).toEqual({ motivo: "secao_alterada" })
    expect(estado().plano?.capa.empresa).toBe("Meu texto")
  })

  it("o autosave recusado por outro documento registra o motivo", async () => {
    abrir()
    fetchMock.mockResolvedValueOnce(recusa("outro_documento"))
    editar("Meu texto")
    await espera(5000)
    expect(estado().conflitos.capa).toEqual({ motivo: "outro_documento" })
    expect(envios()).toHaveLength(1)
  })

  it("salvarPendentes grava as seções sem conflito antes de falhar", async () => {
    const { client } = await emConflito()
    fetchMock.mockResolvedValueOnce(comVersao(aberto(), 2))
    editarFofa("Minha")
    await expect(salvarPendentes(client)).rejects.toThrow()
    expect(envios().map(({ secao }) => secao)).toEqual(["fofa"])
    expect([...estado().dirty]).toEqual(["capa"])
  })

  it("a falha que chega depois da troca de plano é do plano dela", async () => {
    abrir()
    let falhar: (e: Error) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((_, x) => (falhar = x)))
    editar("Meu texto")
    await espera()
    act(() => estado().hidratar({ ...aberto(), id: "p2", versao: `${OUTRO}.1` }))
    falhar(new TypeError("Failed to fetch"))
    await espera(0)
    expect(estado().estadoSalvamento).toBe("salvo")
    expect(estado().guardados.p1.estadoSalvamento).toBe("erro")
  })
  it("abrir outro plano não leva bases nem conflitos, e a volta devolve o texto por salvar", async () => {
    await emConflito()
    act(() => estado().hidratar({ ...aberto(), id: "p2", versao: "00000000-0000-4000-8000-000000000003.1" }))
    expect(estado()).toMatchObject({ conflitos: {}, bases: { capa: "00000000-0000-4000-8000-000000000003.1" } })
    expect(estado().dirty.size).toBe(0)
    act(() => estado().hidratar({ ...aberto(), versao: `${DOC}.8` }))
    expect(estado().plano?.capa.empresa).toBe("Meu texto")
    expect(estado()).toMatchObject({ conflitos: { capa: { motivo: "secao_alterada" } }, bases: { capa: `${DOC}.1` } })
  })

  it("a gravação confirmada depois da troca de plano não volta como texto por salvar", async () => {
    const { unmount } = abrir()
    let chegar: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (chegar = r)))
    editar("Enviado na saída")
    unmount()
    act(() => estado().hidratar({ ...aberto(), id: "p2" }))
    await act(async () => chegar(comVersao(aberto(), 2)))
    await espera(0)
    act(() => estado().hidratar({ ...aberto(), nome: "Do servidor", versao: `${DOC}.2` }))
    expect(estado().plano?.nome).toBe("Do servidor")
    expect(estado().dirty.size).toBe(0)
  })

  describe("plano relido", () => {
    const relido = (n: number, doc?: string) => ({ ...aberto(), capa: { ...aberto().capa, empresa: "Texto do colega" }, versao: `${doc ?? DOC}.${n}` })
    const receber = async (client: QueryClient, plano: unknown) => {
      act(() => void client.setQueryData(["plan", "p1"], plano))
      await espera(0)
    }
    function abrirPlano() {
      const { client } = abrir()
      client.setQueryData(["plan", "p1"], { ...estado().plano })
      renderHook(() => usePlano("p1"), { wrapper: wrapper(client) })
      return client
    }

    it("sem ninguém digitando, atualiza a tela e as bases", async () => {
      const client = abrirPlano()
      const { revisao } = estado()
      await receber(client, relido(4))
      expect(estado().plano?.capa.empresa).toBe("Texto do colega")
      expect(estado().bases.fofa).toBe(`${DOC}.4`)
      expect(estado().revisao).toBe(revisao + 1)
    })

    it("com o foco em um campo, a tela não muda", async () => {
      const client = abrirPlano()
      const campo = document.body.appendChild(document.createElement("input"))
      campo.focus()
      await receber(client, relido(4))
      expect(estado().plano?.capa.empresa).toBe("")
      expect(estado().bases.capa).toBe(`${DOC}.1`)
      campo.remove()
    })

    it("uma leitura ignorada vale quando se repete igual e a pessoa já saiu do campo", async () => {
      const client = abrirPlano()
      const campo = document.body.appendChild(document.createElement("input"))
      campo.focus()
      const leitura = relido(4)
      await receber(client, leitura)
      campo.remove()
      await espera(1000)
      await receber(client, structuredClone(leitura))
      expect(estado().plano?.capa.empresa).toBe("Texto do colega")
    })

    it.each([
      ["texto por salvar", () => estado().atualizarSecao("fofa", { ...estado().plano!.fofa, forcas: ["Minha"] })],
      ["valor inválido", () => estado().marcarRascunhoInvalido(true)],
    ])("com %s, a tela não muda", async (_, preparar) => {
      const client = abrirPlano()
      act(preparar)
      await receber(client, relido(4))
      expect(estado().plano?.capa.empresa).toBe("")
    })

    it("leitura mais antiga que a última gravação é ignorada", async () => {
      const client = abrirPlano()
      fetchMock.mockResolvedValueOnce(comVersao({ ...aberto(), atualizadoEm: "2000-01-01T00:00:00.000Z" }, 6))
      editar("Minha")
      await espera()
      await receber(client, relido(5))
      expect(estado().plano?.capa.empresa).toBe("Minha")
    })

    it("sem diferença nas seções, o conteúdo não é refeito", async () => {
      const client = abrirPlano()
      const { revisao } = estado()
      await receber(client, { ...aberto(), versao: `${DOC}.4` })
      expect(estado().revisao).toBe(revisao)
    })

    it("sem versão, como no protótipo, a tela não é refeita", async () => {
      const client = abrirPlano()
      await receber(client, { ...relido(4), versao: undefined })
      expect(estado().plano?.capa.empresa).toBe("")
    })
  })
})
