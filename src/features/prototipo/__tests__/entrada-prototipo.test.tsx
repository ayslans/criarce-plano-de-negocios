import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ComQuery } from "@/features/__tests__/com-query"
import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))

const assign = vi.fn()

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal("location", { ...window.location, assign })
  // jsdom não implementa o <dialog> modal.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const demo = async () => {
  vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
  vi.resetModules()
  return {
    ...(await import("@/features/entrada/components/TelaEntrada")),
    ...(await import("@/features/prototipo/components/FaixaPrototipo")),
    ...(await import("@/features/prototipo/components/GuardaPrototipo")),
    ...(await import("@/components/layout/BarraJornada")),
    ...(await import("@/features/prototipo/store")),
    ...(await import("@/components/layout/Topbar")),
    // Os provedores precisam vir do mesmo registro de módulos.
    ...(await import("@/features/__tests__/com-query")),
    ...(await import("next-themes")),
  }
}

describe("entrada do protótipo", () => {
  it("mostra os quatro usuários, sem e-mail nem senha, e a marca Jornada Hard", async () => {
    const m = await demo()
    const { container } = render(
      <m.ComQuery>
        <m.TelaEntrada />
      </m.ComQuery>,
    )
    for (const nome of ["Marina Lopes", "Caio Torres", "Helena Prado", "Rafael Nunes"]) expect(screen.getByRole("button", { name: `Entrar como ${nome}` })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Escolha um usuário de teste" })).toBeInTheDocument()
    expect(screen.getByText("Jornada Hard")).toBeInTheDocument()
    expect(container.querySelector("input")).toBeNull()
    expect(screen.queryByRole("link", { name: "Entrar com Google" })).not.toBeInTheDocument()
  })

  it.each([
    ["Marina Lopes", "marina", "/jornada"],
    ["Caio Torres", "caio", "/jornada"],
    ["Helena Prado", "helena", "/mentor"],
    ["Rafael Nunes", "rafael", "/administracao"],
  ])("%s entra com um clique", async (nome, id, destino) => {
    const m = await demo()
    render(
      <m.ComQuery>
        <m.TelaEntrada />
      </m.ComQuery>,
    )
    await userEvent.click(screen.getByRole("button", { name: `Entrar como ${nome}` }))
    expect(m.usePrototipo.getState().sessao).toBe(id)
    expect(push).toHaveBeenCalledWith(destino)
  })

  it("/entrar/mentor mostra os usuários de teste, sem os links entre as entradas nem pedidos", async () => {
    const m = await demo()
    const pedir = vi.fn()
    vi.stubGlobal("fetch", pedir)
    const { default: Page } = await import("@/app/entrar/mentor/page")
    const tela = await Page({ searchParams: Promise.resolve({}) })
    render(<m.ComQuery>{tela}</m.ComQuery>)
    expect(screen.getByRole("button", { name: "Entrar como Helena Prado" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /^Sou / })).not.toBeInTheDocument()
    expect(pedir).not.toHaveBeenCalled()
  })

  it("Helena chega a Avaliações", async () => {
    const m = await demo()
    const { default: MentorLayout } = await import("@/app/mentor/layout")
    const { default: MentorPage } = await import("@/app/mentor/page")
    m.entrarComo("helena")
    render(
      <m.ThemeProvider>
        <m.ComQuery>
          <MentorLayout>
            <MentorPage />
          </MentorLayout>
        </m.ComQuery>
      </m.ThemeProvider>,
    )
    expect(screen.getByRole("heading", { level: 1, name: "Avaliações" })).toBeInTheDocument()
    expect(screen.getByText("Os documentos que aguardam o seu parecer vêm primeiro.")).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it("o convite explica que faz parte do app com servidor, sem pedidos", async () => {
    const m = await demo()
    const pedir = vi.fn()
    vi.stubGlobal("fetch", pedir)
    const { default: Page } = await import("@/app/convite/page")
    render(<m.ComQuery>{await Page({ searchParams: Promise.resolve({}) })}</m.ComQuery>)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Esta tela faz parte do app com servidor.")
    expect(pedir).not.toHaveBeenCalled()
  })

  it("sem o modo demonstração, não mostra usuários de teste", () => {
    render(
      <ComQuery>
        <TelaEntrada />
      </ComQuery>,
    )
    expect(screen.queryByRole("button", { name: /entrar como/i })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Entrar com Google" })).toBeInTheDocument()
    expect(screen.getByText("Jornada Hard")).toBeInTheDocument()
  })
})

describe("faixa do protótipo", () => {
  it("Recomeçar pede confirmação, e Continuar aqui não muda nada", async () => {
    const m = await demo()
    m.entrarComo("caio")
    render(<m.FaixaPrototipo />)
    expect(screen.getByText("Protótipo com dados fictícios")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Recomeçar" }))
    expect(screen.getByRole("button", { name: "Continuar aqui" })).toHaveFocus()
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Continuar aqui" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(m.usePrototipo.getState().sessao).toBe("caio")
    expect(assign).not.toHaveBeenCalled()
  })

  it("confirmado, restaura os dados e leva à entrada", async () => {
    const m = await demo()
    m.entrarComo("caio")
    render(<m.FaixaPrototipo />)
    await userEvent.click(screen.getByRole("button", { name: "Recomeçar" }))
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Recomeçar" }))
    expect(m.usePrototipo.getState().sessao).toBeNull()
    expect(assign).toHaveBeenCalledWith("/entrar/")
  })
})

describe("guarda das rotas", () => {
  it("a casca do plano não aparece para a mentora", async () => {
    const m = await demo()
    vi.doMock("next/navigation", () => ({ useRouter: () => ({ push, replace }), usePathname: () => "/planos/prototipo-caio/capa/" }))
    const { default: DashboardLayout } = await import("@/app/(dashboard)/layout")
    m.entrarComo("helena")
    const { container } = render(
      <m.ComQuery>
        <DashboardLayout>conteúdo</DashboardLayout>
      </m.ComQuery>,
    )
    expect(container).toBeEmptyDOMElement()
    expect(replace).toHaveBeenCalledWith("/entrar")
  })

  it.each([null, "helena" as const, "rafael" as const])("sessão %s não vê a área da startup e volta à entrada", async (id) => {
    const m = await demo()
    if (id) m.entrarComo(id)
    render(<m.GuardaPrototipo papel="startup">conteúdo</m.GuardaPrototipo>)
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument()
    expect(replace).toHaveBeenCalledWith("/entrar")
  })

  it("com o papel certo, entrega a startup atual", async () => {
    const m = await demo()
    m.entrarComo("caio")
    const Nome = () => {
      const { id, jornada } = m.useStartupAtual()
      return `${id}: ${jornada.perfil?.startup}`
    }
    render(
      <m.GuardaPrototipo papel="startup">
        <Nome />
      </m.GuardaPrototipo>,
    )
    expect(screen.getByText("caio: Maré Clara")).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it("nada aparece no HTML exportado", async () => {
    const m = await demo()
    m.entrarComo("helena")
    expect(renderToString(<m.GuardaPrototipo papel="mentor">conteúdo</m.GuardaPrototipo>)).toBe("")
  })
})

describe("barra da jornada", () => {
  it("startup: duas opções, a atual marcada, e Sair encerra a sessão", async () => {
    const m = await demo()
    m.entrarComo("marina")
    render(
      <m.ComQuery>
        <m.BarraJornada variante="startup" atual="documentos" />
      </m.ComQuery>,
    )
    expect(screen.getByRole("link", { name: "Jornada" })).toHaveAttribute("href", "/jornada")
    expect(screen.getByRole("link", { name: "Meus documentos" })).toHaveAttribute("aria-current", "page")
    const saida = screen.getByRole("link", { name: "Sair" })
    saida.addEventListener("click", (e) => e.preventDefault())
    await userEvent.click(saida)
    expect(m.usePrototipo.getState().sessao).toBeNull()
  })

  it("mentora tem a etiqueta e as avaliações; o passo não tem navegação", async () => {
    const m = await demo()
    const barra = (variante: Parameters<typeof m.BarraJornada>[0]) => (
      <m.ComQuery>
        <m.BarraJornada {...variante} />
      </m.ComQuery>
    )
    const { rerender } = render(barra({ variante: "mentor", atual: "avaliacoes" }))
    expect(screen.getByText("Mentor")).toBeInTheDocument()
    // Com etiqueta, o nome dá lugar a ela no celular.
    expect(screen.getByText("Jornada Hard")).toHaveClass("max-sm:sr-only")
    expect(screen.getByRole("link", { name: "Avaliações" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("button", { name: "Alternar tema" })).toBeInTheDocument()
    rerender(barra({ variante: "criarce", atual: "administracao" }))
    expect(screen.getByText("Jornada Hard")).toHaveClass("max-sm:sr-only")
    rerender(barra({ variante: "passo", passo: 2 }))
    expect(screen.getByText("Jornada Hard")).not.toHaveClass("max-sm:sr-only")
    expect(screen.getByText("Passo 2 de 2")).toBeInTheDocument()
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Alternar tema" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Sair" })).toHaveAttribute("href", "/entrar")
  })
})

describe("topo do plano no protótipo", () => {
  it("mostra a marca Jornada Hard e a trilha", async () => {
    const m = await demo()
    render(
      <m.ThemeProvider>
        <m.ComQuery>
          <m.Topbar planId="prototipo-caio" slug="capa" />
        </m.ComQuery>
      </m.ThemeProvider>,
    )
    expect(screen.getByText("Jornada Hard")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Início" })).toHaveAttribute("href", "/planos")
    expect(screen.queryByText("Plano de Negócios")).not.toBeInTheDocument()
  })
})
