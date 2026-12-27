import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import AdministracaoLayout from "@/app/administracao/layout"
import EquipeLayout from "@/app/equipe/layout"
import JornadaLayout from "@/app/jornada/layout"
import MentorLayout from "@/app/mentor/layout"
import MentorPage from "@/app/mentor/page"
import { irParaDestino } from "@/features/conta/cliente-conta"
import { GuardaConta } from "@/features/conta/GuardaConta"
import { LevarQuemEntrou } from "@/features/conta/LevarQuemEntrou"
import { atender, resposta, servidor } from "@/features/jornada/__tests__/api-falsa"
import { comToken, expirarSessao, pedidoDeConta, responderConta, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }), usePathname: () => "/planos" }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const assign = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(async (url: string, init?: RequestInit) => (url === "/api/mentor/startups" ? resposta(200, { startups: [] }) : atender(url, init))))
  responderToken(200)
  await renovarToken()
  vi.stubGlobal("location", { ...window.location, assign })
  for (const espiao of [assign, push, replace]) espiao.mockReset()
  pedidoDeConta.mockClear()
  responderConta(200)
  Object.assign(servidor, { jornada: null, nomeSugerido: null, equipe: null })
  usePlanStore.setState(usePlanStore.getInitialState())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const abrir = (tela: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>{tela}</QueryClientProvider>)
const assentar = () => act(() => new Promise((r) => setTimeout(r, 30)))

describe("guarda das áreas de startup", () => {
  it("startup_ve_a_tela_antes_da_resposta_da_conta", async () => {
    let responder = () => {}
    const espera = new Promise<void>((r) => (responder = r))
    const pronta = pedidoDeConta.getMockImplementation()!
    pedidoDeConta.mockImplementationOnce(() => espera.then(pronta))
    abrir(<GuardaConta tipo="startup">conteúdo</GuardaConta>)
    expect(screen.getByText("conteúdo")).toBeInTheDocument()
    await waitFor(() => expect(pedidoDeConta).toHaveBeenCalled())
    await act(async () => responder())
    await assentar()
    expect(screen.getByText("conteúdo")).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it.each([
    ["mentor", "/jornada", "/mentor", JornadaLayout],
    ["criarce", "/jornada", "/administracao", JornadaLayout],
    ["mentor", "/equipe", "/mentor", EquipeLayout],
    ["criarce", "/equipe", "/administracao", EquipeLayout],
  ] as const)("leva a conta %s de %s a %s", async (tipo, _origem, destino, Layout) => {
    responderConta(200, { tipo })
    abrir(<Layout>conteúdo</Layout>)
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(destino))
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument()
  })

  it("leva o mentor de /planos a /mentor", async () => {
    responderConta(200, { tipo: "mentor" })
    abrir(<DashboardLayout>conteúdo</DashboardLayout>)
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/mentor"))
  })

  it.each([404, 503])("com resposta %i, a tela continua", async (status) => {
    responderConta(status)
    abrir(<GuardaConta tipo="startup">conteúdo</GuardaConta>)
    await waitFor(() => expect(pedidoDeConta).toHaveBeenCalledTimes(4))
    await assentar()
    expect(screen.getByText("conteúdo")).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it("com a sessão expirada, deixa o aviso para a tela", async () => {
    expirarSessao()
    responderConta(401)
    abrir(<GuardaConta tipo="startup">conteúdo</GuardaConta>)
    await waitFor(() => expect(pedidoDeConta).toHaveBeenCalled())
    await assentar()
    expect(screen.getByText("conteúdo")).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()
  })
})

describe("guarda da administração", () => {
  it("espera a leitura, com Carregando, e só então mostra a tela", async () => {
    responderConta(200, { tipo: "criarce" })
    abrir(<AdministracaoLayout>conteúdo</AdministracaoLayout>)
    expect(screen.getByRole("status")).toHaveTextContent("Carregando")
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument()
    expect(await screen.findByText("conteúdo")).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it("leva a startup de /administracao a /jornada, sem mostrar a tela", async () => {
    responderConta(200, { tipo: "startup" })
    abrir(<AdministracaoLayout>conteúdo</AdministracaoLayout>)
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/jornada"))
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument()
  })

  it("em falha, explica, e Tentar novamente recupera", async () => {
    responderConta(503)
    abrir(<AdministracaoLayout>conteúdo</AdministracaoLayout>)
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar sua conta.")
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument()
    responderConta(200, { tipo: "criarce" })
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    expect(await screen.findByText("conteúdo")).toBeInTheDocument()
  })

  it("com a sessão expirada, leva à entrada", async () => {
    expirarSessao()
    responderConta(401)
    abrir(<AdministracaoLayout>conteúdo</AdministracaoLayout>)
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/entrar"))
  })
})

describe("área do mentor no app com servidor", () => {
  it("mostra Avaliações na barra do mentor", async () => {
    responderConta(200, { tipo: "mentor" })
    abrir(
      <MentorLayout>
        <MentorPage />
      </MentorLayout>,
    )
    expect(await screen.findByRole("heading", { level: 1, name: "Avaliações" })).toBeInTheDocument()
    expect(screen.getByText("Nenhum documento aguarda o seu parecer agora.")).toBeInTheDocument()
    expect(screen.getByText("Mentor")).toBeInTheDocument()
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["Avaliações", "Startups"])
  })

  it.each([
    ["startup", "/jornada"],
    ["criarce", "/administracao"],
  ] as const)("leva a conta %s a %s, sem mostrar a tela", async (tipo, destino) => {
    responderConta(200, { tipo })
    abrir(<MentorLayout>conteúdo</MentorLayout>)
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(destino))
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument()
  })
})

describe("quem já entrou e abre a entrada do mentor", () => {
  it.each([
    ["startup", "/jornada"],
    ["mentor", "/mentor"],
  ] as const)("a conta %s vai a %s", async (tipo, destino) => {
    responderConta(200, { tipo })
    abrir(<LevarQuemEntrou />)
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(destino))
  })

  it.each([401, 503])("com a resposta %i, a entrada fica", async (status) => {
    if (status === 401) expirarSessao()
    responderConta(status)
    abrir(<LevarQuemEntrou />)
    await waitFor(() => expect(pedidoDeConta).toHaveBeenCalled())
    await assentar()
    expect(replace).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
  })
})

it.each([
  ["criarce", "criarce"],
  ["startup", "startup"],
  ["mentor", "startup"],
] as const)("conta %s inativa, na área %s, vê só a explicação e Sair", async (tipo, area) => {
  responderConta(200, { tipo, ativo: false })
  abrir(<GuardaConta tipo={area}>conteúdo</GuardaConta>)
  expect(await screen.findByText("Esta conta não está ativa.")).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument()
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument()
  expect(screen.queryByText("conteúdo")).not.toBeInTheDocument()
  expect(replace).not.toHaveBeenCalled()
})

describe("destino depois do login", () => {
  it.each([
    ["startup", "/jornada"],
    ["mentor", "/mentor"],
    ["criarce", "/administracao"],
  ] as const)("a conta %s vai a %s", async (tipo, destino) => {
    responderConta(200, { tipo })
    await irParaDestino()
    expect(assign).toHaveBeenCalledExactlyOnceWith(destino)
  })

  it("se a leitura falhar, vai a /jornada", async () => {
    pedidoDeConta.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await irParaDestino()
    expect(assign).toHaveBeenCalledExactlyOnceWith("/jornada")
  })
})
