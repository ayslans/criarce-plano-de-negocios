import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { metadata as metadataRelatorio } from "@/app/(dashboard)/planos/[id]/relatorio/page"
import PlanosPage, { metadata } from "@/app/(dashboard)/planos/page"
import { Providers } from "@/components/providers"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, expirarSessao, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ usePathname: () => "/planos", useRouter: () => ({ push }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }), ThemeProvider: ({ children }: { children: ReactNode }) => children }))

const fetchMock = vi.fn()
const resposta = (status: number, corpo: unknown = {}) => ({ ok: status < 400, status, json: async () => corpo })
const plano = { ...planoPadrao("Horta Viva"), id: "p1" }
const VAZIO = "Seu primeiro documento é o Plano de Negócios. Vamos começar?"

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <DashboardLayout>
        <PlanosPage />
      </DashboardLayout>
    </QueryClientProvider>,
  )
const botao = (name: string) => screen.queryByRole("button", { name })
const titulos = () => {
  expect(screen.getByRole("heading", { level: 1, name: "Meus documentos" })).toBeInTheDocument()
  expect(screen.getByRole("heading", { level: 2, name: "Plano de Negócios" })).toBeInTheDocument()
}

beforeEach(() => {
  // O nome, para a fala do Ivo, vem da jornada.
  vi.stubGlobal("fetch", comToken((url, init) => (url === "/api/jornada" ? resposta(200, { jornada: null, nomeSugerido: null, equipe: null }) : fetchMock(url, init))))
  responderToken(200)
  vi.stubGlobal("location", { assign: vi.fn(), href: "http://localhost/planos" })
  fetchMock.mockReset()
  push.mockReset()
  usePlanStore.setState(usePlanStore.getInitialState())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe("Meus documentos no app", () => {
  it("mostra o título, a seção, os planos e Novo plano, sem os documentos das próximas entregas", async () => {
    fetchMock.mockResolvedValue(resposta(200, [plano]))
    abrir()
    expect(await screen.findByRole("link", { name: "Continuar: Plano de Negócios" })).toHaveAttribute("href", "/planos/p1/capa")
    titulos()
    expect(screen.getByText("Horta Viva")).toBeInTheDocument()
    expect(botao("Novo plano")).toBeInTheDocument()
    expect(botao("Começar")).not.toBeInTheDocument()
    expect(screen.queryByText(VAZIO)).not.toBeInTheDocument()
    for (const nome of ["Documento de Requisitos", "Levantamento Técnico", "Lista de Compras"])
      expect(screen.queryByText(nome)).not.toBeInTheDocument()
  })

  it("a barra leva à jornada, marca Meus documentos e traz tema e Sair", async () => {
    fetchMock.mockResolvedValue(resposta(200, []))
    abrir()
    const nav = screen.getByRole("navigation", { name: "Principal" })
    expect(within(nav).getByRole("link", { name: "Jornada" })).toHaveAttribute("href", "/jornada")
    expect(within(nav).getByRole("link", { name: "Meus documentos" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("button", { name: "Alternar tema" })).toBeInTheDocument()
    expect(botao("Sair")).toBeInTheDocument()
    expect(screen.getByText("IMPULSIONA")).toBeInTheDocument()
    await screen.findByText(VAZIO)
  })

  it("sem planos, só Começar cria o plano e abre a capa", async () => {
    fetchMock.mockImplementation(async (_url, init) => (init?.method === "POST" ? resposta(201, plano) : resposta(200, [])))
    abrir()
    await screen.findByText(VAZIO)
    expect(botao("Novo plano")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Começar" }))
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/planos/p1/capa"))
    expect(fetchMock.mock.calls.some(([url, init]) => url === "/api/plans" && init?.method === "POST")).toBe(true)
    // A troca de tela demora: até lá, um segundo clique não pode criar outro plano.
    expect(screen.getByRole("button", { name: "Começar" })).toBeDisabled()
  })

  it("enquanto carrega, mostra o título, sem estado vazio nem ação", () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    abrir()
    expect(screen.getByRole("heading", { level: 1, name: "Meus documentos" })).toBeInTheDocument()
    expect(screen.getByText("Carregando planos")).toBeInTheDocument()
    expect(screen.queryByText(VAZIO)).not.toBeInTheDocument()
    expect(botao("Começar") ?? botao("Novo plano")).toBeNull()
  })

  it("avisa a falha ao listar, sem estado vazio", async () => {
    fetchMock.mockResolvedValue(resposta(500))
    abrir()
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar os planos.")
    expect(screen.queryByText(VAZIO)).not.toBeInTheDocument()
    expect(botao("Começar") ?? botao("Novo plano")).toBeNull()
  })

  it("avisa a falha ao criar", async () => {
    fetchMock.mockResolvedValueOnce(resposta(200, [])).mockResolvedValue(resposta(500))
    abrir()
    await userEvent.click(await screen.findByRole("button", { name: "Começar" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível criar o plano.")
    expect(push).not.toHaveBeenCalled()
  })

  it("com a sessão expirada e pendências, mostra o aviso para voltar ao plano", async () => {
    await renovarToken()
    expirarSessao()
    const base = { ...plano }
    usePlanStore.getState().hidratar(base)
    usePlanStore.getState().atualizarSecao("capa", { ...base.capa, empresa: "Pendente" })
    fetchMock.mockResolvedValue(resposta(401))
    abrir()
    expect(await screen.findByRole("link", { name: "Voltar ao plano" })).toHaveAttribute("href", "/planos/p1/capa")
    expect(screen.queryByText("Não foi possível carregar os planos.")).not.toBeInTheDocument()
  })

  it("define o título da aba da lista e do relatório", () => {
    expect(metadata.title).toBe("Meus documentos · Jornada Hard")
    expect(metadataRelatorio.title).toBe("Plano de Negócios · CriarCE")
  })
})

describe("texto não salvo fora da tela do plano", () => {
  const { hidratar, atualizarSecao, marcarErro, marcarSalvando } = usePlanStore.getState()
  const deixar = (nome: string, id: string) => {
    // O mesmo nome do cartão: o da empresa, quando há.
    hidratar({ ...planoPadrao("Novo plano"), id, capa: { empresa: nome, cliente: "" } })
    atualizarSecao("parecer", { ...usePlanStore.getState().plano!.parecer })
  }
  const fechar = () => {
    const evento = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(evento)
    return evento.defaultPrevented
  }

  it("cada plano tem uma linha no topo, com a ação de abrir", async () => {
    fetchMock.mockResolvedValue(resposta(200, [plano]))
    deixar("Plano da Marina", "p1")
    marcarErro("p1")
    deixar("Plano do Caio", "p2")
    marcarErro("p2")
    hidratar({ ...planoPadrao("Sem pendência"), id: "p3" })
    abrir()
    expect(screen.getByText("Plano da Marina tem texto que ainda não foi salvo.")).toBeInTheDocument()
    expect(screen.getByText("Plano do Caio tem texto que ainda não foi salvo.")).toBeInTheDocument()
    const acoes = screen.getAllByRole("link", { name: "Abrir o plano" })
    expect(acoes.map((a) => a.getAttribute("href")).sort()).toEqual(["/planos/p1/capa", "/planos/p2/capa"])
    expect(screen.queryByText(/^Sem pendência tem/)).not.toBeInTheDocument()
  })

  it("a gravação feita ao sair da tela não chega a mostrar o aviso; a que falha, sim", () => {
    fetchMock.mockResolvedValue(resposta(200, [plano]))
    deixar("Plano da Marina", "p1")
    abrir()
    // A lista aparece antes de o envio começar.
    expect(screen.queryByText(/ainda não foi salvo/)).not.toBeInTheDocument()
    act(() => marcarSalvando())
    expect(screen.queryByText(/ainda não foi salvo/)).not.toBeInTheDocument()
    // A região já existe quando o texto chega: só assim o leitor de tela o anuncia.
    const regiao = screen.getByRole("status")
    expect(regiao).toBeEmptyDOMElement()
    act(() => marcarErro("p1"))
    expect(regiao).toHaveTextContent("Plano da Marina tem texto que ainda não foi salvo.")
  })

  it.each([
    ["aberto", () => deixar("Aberto", "p1"), true],
    ["deixado", () => (deixar("Deixado", "p1"), hidratar({ ...planoPadrao("Outro"), id: "p2" })), true],
    ["sem pendência", () => hidratar({ ...planoPadrao("Outro"), id: "p2" }), false],
  ])("fechar a aba fora do plano, com um plano %s", (_, preparar, pergunta) => {
    preparar()
    const { unmount } = render(<Providers>qualquer tela</Providers>)
    expect(fechar()).toBe(pergunta)
    unmount()
    expect(fechar()).toBe(false)
  })

  it("descartar o texto e sair no mesmo passo, como em Sair sem salvar, não pergunta de novo", () => {
    deixar("Aberto", "p1")
    render(<Providers>qualquer tela</Providers>)
    expect(fechar()).toBe(true)
    // Sem act: a navegação começa antes de o React atualizar a página.
    usePlanStore.setState({ dirty: new Set(), guardados: {} })
    expect(fechar()).toBe(false)
  })

  it("sem nada por salvar, a página não escuta o fechamento, e o navegador pode guardá-la para o Voltar", () => {
    const ouvir = vi.spyOn(window, "addEventListener")
    const escutas = () => ouvir.mock.calls.filter(([tipo]) => tipo === "beforeunload").length
    const base = { ...planoPadrao("Aberto"), id: "p1" }
    hidratar(base)
    render(<Providers>qualquer tela</Providers>)
    expect(escutas()).toBe(0)
    act(() => atualizarSecao("capa", { ...base.capa, empresa: "Maré" }))
    expect(escutas()).toBe(1)
    expect(fechar()).toBe(true)
    const { plano: aberto, marcarSalvo } = usePlanStore.getState()
    const parar = vi.spyOn(window, "removeEventListener")
    act(() => marcarSalvo("p1", "capa", { dados: aberto!.capa }))
    expect(parar.mock.calls.filter(([tipo]) => tipo === "beforeunload")).toHaveLength(1)
    expect(fechar()).toBe(false)
  })
})
