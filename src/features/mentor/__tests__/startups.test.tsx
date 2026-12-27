import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { resposta } from "@/features/jornada/__tests__/api-falsa"
import type { StartupDoMentor } from "@/features/mentor/cliente-mentor"
import { StartupsDaApi } from "@/features/mentor/components/StartupsDaApi"
import { comToken, expirarSessao, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const SEM_VINCULOS = "Os vínculos são criados pela equipe do CriarCE."
const FALHA = "Não foi possível carregar as suas startups."
const AVISO = "O conteúdo aparece aqui quando a startup enviar cada documento."

const startup = (nome: string, situacao: StartupDoMentor["documentos"][number]["situacao"] = "nao-iniciado"): StartupDoMentor => ({
  id: nome,
  nome,
  listaEnviadaEm: null,
  documentos: (["plano", "requisitos", "levantamento"] as const).map((tipo) => ({ tipo, situacao, enviadoEm: null, prazo: null })),
})
const HORTA = startup("Horta Viva")
const MARE = startup("Maré Clara", "em-preenchimento")

const pedidos = vi.fn<(url: string) => Promise<ReturnType<typeof resposta>>>()
const responder = (...startups: StartupDoMentor[]) => pedidos.mockImplementation(async () => resposta(200, { startups }))
const assign = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(pedidos))
  responderToken(200)
  await renovarToken()
  vi.stubGlobal("location", { ...window.location, assign: assign.mockReset() })
  pedidos.mockReset()
  responder(HORTA, MARE)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <StartupsDaApi />
    </QueryClientProvider>,
  )
const voltarParaAAba = () => act(() => void window.dispatchEvent(new Event("visibilitychange")))
const cartao = async (nome: string) => within((await screen.findByRole("heading", { level: 2, name: nome })).closest("li")!)

describe("startups do mentor", () => {
  it("cada cartão traz os três documentos, com a situação de cada um, e a explicação uma vez, sem ação", async () => {
    abrir()
    expect((await cartao("Horta Viva")).getAllByText("Não iniciado")).toHaveLength(3)
    const mare = await cartao("Maré Clara")
    for (const texto of ["Plano de Negócios", "Documento de Requisitos", "Levantamento Técnico", AVISO]) expect(mare.getByText(texto)).toBeInTheDocument()
    expect(mare.getAllByText("Em preenchimento")).toHaveLength(3)
    expect(within(screen.getByRole("main")).queryByRole("button")).not.toBeInTheDocument()
    expect(within(screen.getByRole("main")).queryByRole("link", { name: /Avaliar|Ver parecer/ })).not.toBeInTheDocument()
    expect(screen.queryByText(SEM_VINCULOS)).not.toBeInTheDocument()
    expect(pedidos.mock.calls.map(([url]) => url)).toEqual(["/api/mentor/startups"])
  })

  it("cada cartão traz a Lista de Compras, com o último envio e a ação que leva a ela", async () => {
    responder(HORTA, { ...MARE, listaEnviadaEm: "2027-01-05T15:00:00.000Z" })
    abrir()
    const horta = await cartao("Horta Viva")
    expect(horta.getByText("Não enviada")).toBeInTheDocument()
    expect(horta.getByRole("link", { name: "Montar lista: Lista de Compras, Horta Viva" })).toHaveAttribute("href", "/mentor/Horta Viva/lista")
    const mare = await cartao("Maré Clara")
    expect(mare.getByText("Enviada em 5 de janeiro de 2027")).toBeInTheDocument()
    expect(mare.getByRole("link", { name: "Atualizar lista: Lista de Compras, Maré Clara" })).toBeInTheDocument()
  })

  it("a barra traz Avaliações e Startups, com a página atual marcada", async () => {
    abrir()
    await cartao("Horta Viva")
    const opcoes = within(screen.getByRole("navigation", { name: "Principal" })).getAllByRole("link")
    expect(opcoes.map((o) => [o.textContent, o.getAttribute("href"), o.getAttribute("aria-current")])).toEqual([
      ["Avaliações", "/mentor", null],
      ["Startups", "/mentor/startups", "page"],
    ])
  })

  it("sem vínculos, explica quem os cria", async () => {
    responder()
    abrir()
    expect(await screen.findByText(SEM_VINCULOS)).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1, name: "Startups" })).toBeInTheDocument()
    expect(screen.queryByRole("list")).not.toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("a falha não vira lista vazia, e Tentar novamente recupera", async () => {
    pedidos.mockRejectedValue(new TypeError("Failed to fetch"))
    abrir()
    expect(await screen.findByRole("alert")).toHaveTextContent(FALHA)
    expect(screen.queryByText(SEM_VINCULOS)).not.toBeInTheDocument()
    responder(MARE)
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    await cartao("Maré Clara")
  })

  it("ao voltar para a aba, o vínculo encerrado some e o novo aparece", async () => {
    responder(HORTA)
    abrir()
    await cartao("Horta Viva")
    responder(MARE)
    voltarParaAAba()
    await cartao("Maré Clara")
    expect(screen.queryByText("Horta Viva")).not.toBeInTheDocument()
  })

  it("a releitura que falha mantém o que está na tela", async () => {
    abrir()
    await cartao("Horta Viva")
    pedidos.mockClear().mockImplementation(async () => resposta(503))
    voltarParaAAba()
    await waitFor(() => expect(pedidos).toHaveBeenCalledTimes(4))
    await act(() => new Promise((r) => setTimeout(r, 30)))
    await cartao("Horta Viva")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  // Não é uma falha: o servidor respondeu que a pessoa já não alcança a lista.
  it("sem acesso na releitura, os nomes saem no primeiro 403 e não voltam com uma falha depois", async () => {
    abrir()
    await cartao("Horta Viva")
    pedidos.mockClear().mockImplementation(async () => resposta(403, { erro: "Esta conta não está ativa." }))
    voltarParaAAba()
    expect(await screen.findByRole("alert")).toHaveTextContent(FALHA)
    expect(screen.queryByText("Horta Viva")).not.toBeInTheDocument()
    await act(() => new Promise((r) => setTimeout(r, 30)))
    expect(pedidos).toHaveBeenCalledTimes(1)

    pedidos.mockClear().mockImplementation(async () => resposta(503))
    voltarParaAAba()
    await waitFor(() => expect(pedidos).toHaveBeenCalledTimes(4))
    await act(() => new Promise((r) => setTimeout(r, 30)))
    expect(screen.getByRole("alert")).toHaveTextContent(FALHA)
    expect(screen.queryByText("Horta Viva")).not.toBeInTheDocument()

    responder(HORTA)
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    await cartao("Horta Viva")
  })

  it("com a sessão terminada na releitura, os nomes saem da tela e a pessoa vai à entrada", async () => {
    abrir()
    await cartao("Horta Viva")
    expirarSessao()
    pedidos.mockImplementation(async () => resposta(401))
    voltarParaAAba()
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/entrar"))
    expect(screen.queryByText("Horta Viva")).not.toBeInTheDocument()
  })
})

describe("no protótipo", () => {
  it("a barra da mentora leva a Startups, com os dados da store e sem pedidos", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    vi.resetModules()
    localStorage.clear()
    const pedir = vi.fn()
    vi.stubGlobal("fetch", pedir)
    const { default: MentorLayout } = await import("@/app/mentor/layout")
    const { default: MentorPage } = await import("@/app/mentor/page")
    const { default: StartupsPage } = await import("@/app/mentor/startups/page")
    const { ComQuery } = await import("@/features/__tests__/com-query")
    const { criarEquipe, definirMentoria, entrarComo, iniciarPlano } = await import("@/features/prototipo/store")
    entrarComo("helena")
    const tela = (pagina: React.ReactNode) => (
      <ComQuery>
        <MentorLayout>{pagina}</MentorLayout>
      </ComQuery>
    )
    const { rerender } = render(tela(<MentorPage />))
    expect(screen.getByRole("link", { name: "Startups" })).toHaveAttribute("href", "/mentor/startups")
    rerender(tela(<StartupsPage />))
    const nomes = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)
    expect(nomes()).toEqual(["Maré Clara"])
    // A situação de "Avaliações". O Levantamento Técnico ainda não foi enviado.
    for (const texto of ["Ajustes solicitados", "Em avaliação", "Em preenchimento", AVISO]) expect((await cartao("Maré Clara")).getByText(texto)).toBeInTheDocument()

    act(() => criarEquipe("marina"))
    expect(nomes()).toEqual(["Maré Clara"])
    act(() => definirMentoria("marina", true))
    expect(nomes()).toEqual(["Horta Viva", "Maré Clara"])
    expect((await cartao("Horta Viva")).getAllByText("Não iniciado")).toHaveLength(3)
    act(() => iniciarPlano("marina"))
    for (const texto of ["Em preenchimento", AVISO]) expect((await cartao("Horta Viva")).getByText(texto)).toBeInTheDocument()

    act(() => definirMentoria("caio", false))
    expect(nomes()).toEqual(["Horta Viva"])
    expect(pedir).not.toHaveBeenCalled()
  })
})
