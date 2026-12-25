import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PlanoCarregado } from "@/features/plano/components/PlanoCarregado"
import { irParaEntrada } from "@/features/plano/cliente-planos"
import { DocumentosDaApi } from "@/features/documentos/components/DocumentosDaApi"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, expirarSessao, pedidoDeToken, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "p1" }), usePathname: () => "/planos/p1/capa", useRouter: () => ({ push }) }))

const assign = vi.fn()
const reload = vi.fn()
const fetchMock = vi.fn()
const resposta = (status: number, corpo: unknown = {}) => ({ ok: status < 400, status, json: async () => corpo })

// Sem retry: false aqui, de propósito: a tela não pode insistir numa sessão expirada.
const renderizar = (tela: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{tela}</QueryClientProvider>)

beforeEach(async () => {
  // O nome, para a fala do Ivo, é outra leitura de Meus documentos.
  vi.stubGlobal("fetch", comToken((url, init) => (url === "/api/jornada" ? resposta(200, { jornada: null, nomeSugerido: null, equipe: null }) : fetchMock(url, init))))
  // O token ainda vale no relógio do navegador, mas a sessão já acabou no servidor.
  responderToken(200)
  await renovarToken()
  expirarSessao()
  vi.stubGlobal("location", { assign, reload, href: "http://localhost/planos" })
  fetchMock.mockReset()
  assign.mockReset()
  reload.mockReset()
  usePlanStore.setState(usePlanStore.getInitialState())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe("sessão expirada", () => {
  it("na lista de planos, 401 leva a /entrar sem repetir a consulta", async () => {
    fetchMock.mockResolvedValue(resposta(401))
    renderizar(<DocumentosDaApi />)
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("ao abrir um plano, 401 leva a /entrar", async () => {
    fetchMock.mockResolvedValue(resposta(401))
    renderizar(<PlanoCarregado>conteudo</PlanoCarregado>)
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"))
  })

  it("ao criar um plano, 401 leva a /entrar", async () => {
    fetchMock.mockResolvedValueOnce(resposta(200, [])).mockResolvedValue(resposta(401))
    renderizar(<DocumentosDaApi />)
    await userEvent.click(await screen.findByRole("button", { name: "Começar" }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"))
    expect(push).not.toHaveBeenCalled()
  })

  const plano = () => ({ ...planoPadrao("Teste"), id: "p1" })
  const editarSemSalvar = () => {
    const base = plano()
    usePlanStore.getState().hidratar(base)
    usePlanStore.getState().atualizarSecao("capa", { ...base.capa, empresa: "Pendente" })
  }

  it("com o plano aberto, um refetch com 401 mantém o formulário e não navega", async () => {
    fetchMock.mockResolvedValueOnce(resposta(200, plano())).mockResolvedValue(resposta(401))
    const client = new QueryClient()
    render(
      <QueryClientProvider client={client}>
        <PlanoCarregado>conteudo</PlanoCarregado>
      </QueryClientProvider>,
    )
    await screen.findByText("conteudo")
    await act(() => client.refetchQueries({ queryKey: ["plan", "p1"] }))
    // O Query avisa a tela num timer: sem esta espera o teste olharia antes do novo render.
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(client.getQueryState(["plan", "p1"])?.status).toBe("error")
    expect(screen.getByText("conteudo")).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()
  })

  it.each([
    ["na lista", () => resposta(401)],
    ["ao criar um plano", (_url: string, init?: RequestInit) => (init?.method === "POST" ? resposta(401) : resposta(200, []))],
  ])("%s, com alterações pendentes avisa em vez de navegar", async (caso, responder) => {
    editarSemSalvar()
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => responder(url, init))
    renderizar(<DocumentosDaApi />)
    if (caso === "ao criar um plano") await userEvent.click(await screen.findByRole("button", { name: "Começar" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sua sessão expirou e há alterações não salvas. Entre de novo em outra aba e volte ao plano para salvar.",
    )
    const outraAba = screen.getByRole("link", { name: "Entrar em outra aba" })
    expect(outraAba).toHaveAttribute("href", "/entrar")
    expect(outraAba).toHaveAttribute("target", "_blank")
    expect(outraAba).toHaveAttribute("rel", "noopener")
    expect(screen.getByRole("link", { name: "Voltar ao plano" })).toHaveAttribute("href", "/planos/p1/capa")
    expect(assign).not.toHaveBeenCalled()
  })

  it.each([
    ["na lista", () => <DocumentosDaApi />],
    ["ao abrir um terceiro plano", () => <PlanoCarregado>conteudo</PlanoCarregado>],
  ])("%s, o texto por salvar de um plano deixado antes também impede a navegação", async (caso, tela) => {
    usePlanStore.getState().hidratar({ ...planoPadrao("Deixado"), id: "p3" })
    usePlanStore.getState().atualizarSecao("capa", { empresa: "Pendente", cliente: "" })
    usePlanStore.getState().hidratar({ ...planoPadrao("Aberto"), id: "p2" })
    fetchMock.mockResolvedValue(resposta(401))
    renderizar(tela())
    if (caso === "na lista") expect(await screen.findByRole("link", { name: "Voltar ao plano" })).toHaveAttribute("href", "/planos/p3/capa")
    else await screen.findByText("Não foi possível abrir este plano.")
    expect(assign).not.toHaveBeenCalled()
  })

  it("ao abrir outro plano com alterações pendentes não navega", async () => {
    editarSemSalvar()
    usePlanStore.setState({ plano: { ...usePlanStore.getState().plano!, id: "p2" } })
    fetchMock.mockResolvedValue(resposta(401))
    renderizar(<PlanoCarregado>conteudo</PlanoCarregado>)
    await screen.findByText("Não foi possível abrir este plano.")
    expect(assign).not.toHaveBeenCalled()
  })

  it("ao reabrir o plano com sessão válida, mantém e reenvia as alterações pendentes", async () => {
    editarSemSalvar()
    fetchMock.mockResolvedValue(resposta(200, plano()))
    renderizar(<PlanoCarregado>conteudo</PlanoCarregado>)
    await waitFor(() => expect(usePlanStore.getState().dirty.size).toBe(0), { timeout: 3000 })
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("Pendente")
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH")!
    expect(patch[0]).toBe("/api/plans/p1/sections/capa")
    expect(JSON.parse(patch[1].body).empresa).toBe("Pendente")
  })

  it("com o plano aberto, voltar para a aba renova o token; ao sair do plano, não", async () => {
    fetchMock.mockResolvedValue(resposta(200, plano()))
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <PlanoCarregado>conteudo</PlanoCarregado>
      </QueryClientProvider>,
    )
    await screen.findByText("conteudo")
    responderToken(200)
    pedidoDeToken.mockClear()
    document.dispatchEvent(new Event("visibilitychange"))
    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
    unmount()
    document.dispatchEvent(new Event("visibilitychange"))
    expect(pedidoDeToken).toHaveBeenCalledTimes(1)
  })

  it("ao voltar pelo botão do navegador, a página restaurada da memória recarrega", () => {
    irParaEntrada()
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false }))
    expect(reload).not.toHaveBeenCalled()
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
    expect(reload).toHaveBeenCalled()
  })
})
