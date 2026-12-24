import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { metadata as metadataRelatorio } from "@/app/(dashboard)/planos/[id]/relatorio/page"
import PlanosPage, { metadata } from "@/app/(dashboard)/planos/page"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, expirarSessao, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ usePathname: () => "/planos", useRouter: () => ({ push }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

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
const semJornada = () => expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/jornada"))).toEqual([])
const titulos = () => {
  expect(screen.getByRole("heading", { level: 1, name: "Meus documentos" })).toBeInTheDocument()
  expect(screen.getByRole("heading", { level: 2, name: "Plano de Negócios" })).toBeInTheDocument()
}

beforeEach(() => {
  vi.stubGlobal("fetch", comToken(fetchMock))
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
    expect(await screen.findByRole("link", { name: /Horta Viva/ })).toHaveAttribute("href", "/planos/p1/capa")
    titulos()
    expect(botao("Novo plano")).toBeInTheDocument()
    expect(botao("Começar")).not.toBeInTheDocument()
    expect(screen.queryByText(VAZIO)).not.toBeInTheDocument()
    for (const nome of ["Documento de Requisitos", "Levantamento Técnico", "Lista de Compras"])
      expect(screen.queryByText(nome)).not.toBeInTheDocument()
    semJornada()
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
    semJornada()
  })

  it("enquanto carrega, mostra o título e a seção, sem estado vazio nem ação", () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    abrir()
    titulos()
    expect(screen.getByText("Carregando planos")).toBeInTheDocument()
    expect(screen.queryByText(VAZIO)).not.toBeInTheDocument()
    expect(botao("Começar") ?? botao("Novo plano")).toBeNull()
  })

  it("avisa a falha ao listar, sem estado vazio", async () => {
    fetchMock.mockResolvedValue(resposta(500))
    abrir()
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar os planos.")
    titulos()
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