import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { ETAPAS, proximaTela, telaAnterior, telaPorSlug } from "@/lib/etapas"

vi.mock("next/navigation", () => ({
  usePathname: () => "/planos/p1/financeiro/dre-indicadores",
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const renderizar = () => render(<DashboardLayout>conteudo</DashboardLayout>)

describe("shell da aplicação", () => {
  it("mostra o breadcrumb da tela atual", () => {
    renderizar()
    expect(screen.getByText("Etapa 5 · Financeiro › DRE e indicadores")).toBeInTheDocument()
  })

  it("lista as seis etapas no menu", () => {
    renderizar()
    const menu = screen.getByRole("navigation", { name: "Etapas do plano" })
    expect(within(menu).getAllByRole("listitem")).toHaveLength(6)
  })

  it("mostra a marca e o nome no topo", () => {
    renderizar()
    expect(screen.getByAltText("CriarCE")).toBeInTheDocument()
    expect(screen.getByText("Plano de Negócios")).toBeInTheDocument()
  })

  it("mostra o rodapé institucional", () => {
    renderizar()
    expect(screen.getByText("IMPULSIONA")).toHaveClass("text-verde-ceara")
    expect(screen.getByText(/SEU PLANO QUE/)).toBeInTheDocument()
    expect(screen.getByText("Governo do Ceará · Secitece")).toBeInTheDocument()
  })

  it("oferece o alternador de tema", () => {
    renderizar()
    expect(screen.getByRole("button", { name: "Alternar tema" })).toBeInTheDocument()
  })

  it("renderiza o conteúdo e a navegação entre telas", () => {
    renderizar()
    expect(screen.getByText("conteudo")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Voltar" })).toHaveAttribute("href", "/planos/p1/financeiro/sazonalidade")
    expect(screen.getByRole("button", { name: "Salvar e continuar" })).toBeInTheDocument()
  })
})

describe("etapas", () => {
  it("define seis etapas", () => {
    expect(ETAPAS.map((e) => e.numero)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it("encontra telas por slug e navega entre elas", () => {
    expect(telaPorSlug("financeiro/dre-indicadores")?.etapa.nome).toBe("Financeiro")
    expect(telaPorSlug("inexistente")).toBeUndefined()
    expect(proximaTela("sumario")?.tela.slug).toBe("mercado")
    expect(telaAnterior("mercado")?.tela.slug).toBe("sumario")
    expect(telaAnterior("capa")).toBeUndefined()
    expect(proximaTela("relatorio")).toBeUndefined()
  })
})

describe("SaveStatus", () => {
  it.each([
    ["erro", "Não salvo"],
    ["salvando", "Salvando"],
    ["pendente", "Alterações pendentes"],
  ] as const)("estado %s mostra %s", (estado, texto) => {
    render(<SaveStatus estado={estado} />)
    expect(screen.getByText(texto)).toBeInTheDocument()
  })

  it("estado salvo mostra o tempo decorrido", () => {
    render(<SaveStatus estado="salvo" salvoEm={new Date(Date.now() - 2000)} />)
    expect(screen.getByText("Salvo há 2s")).toBeInTheDocument()
  })
})
