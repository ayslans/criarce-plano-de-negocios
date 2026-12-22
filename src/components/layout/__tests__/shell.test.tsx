import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { WizardNavigation } from "@/components/layout/WizardNavigation"
import { ETAPAS, proximaTela, telaAnterior, telaPorSlug } from "@/lib/etapas"

const push = vi.hoisted(() => vi.fn())
const caminho = vi.hoisted(() => ({ atual: "/planos/p1/financeiro/dre-indicadores" }))
vi.mock("next/navigation", () => ({
  usePathname: () => caminho.atual,
  useRouter: () => ({ push }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const renderizar = () => render(<DashboardLayout>conteudo</DashboardLayout>)

describe("shell da aplicação", () => {
  it("mostra o breadcrumb da tela atual", () => {
    renderizar()
    const trilha = screen.getByRole("navigation", { name: "Trilha" })
    expect(trilha).toHaveTextContent("Início › Etapa 5 · Financeiro › DRE e indicadores")
    expect(within(trilha).getByRole("link", { name: "Início" })).toHaveAttribute("href", "/planos")
    expect(within(trilha).getByRole("link", { name: "Etapa 5 · Financeiro" })).toHaveAttribute("href", "/planos/p1/financeiro/investimentos")
    expect(within(trilha).getByText("DRE e indicadores")).toHaveAttribute("aria-current", "page")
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
    expect(screen.getByText("IMPULSIONA")).toHaveClass("text-verde-texto")
    expect(screen.getByText(/SEU PLANO QUE/)).toBeInTheDocument()
    expect(screen.getByText("Governo do Ceará · Secitece")).toBeInTheDocument()
  })

  it("oferece o botão de sair, que volta para a entrada", () => {
    renderizar()
    expect(screen.getByRole("link", { name: "Sair" })).toHaveAttribute("href", "/entrar")
  })

  it("oferece o alternador de tema", () => {
    renderizar()
    expect(screen.getByRole("button", { name: "Alternar tema" })).toBeInTheDocument()
  })

  it("abre a gaveta de etapas no celular e fecha ao escolher uma etapa", async () => {
    renderizar()
    await userEvent.click(screen.getByRole("button", { name: "Abrir menu" }))
    const gaveta = await screen.findByRole("dialog", { name: "Etapas do plano" })
    await userEvent.click(within(gaveta).getByRole("link", { name: /2\. Mercado/ }))
    expect(screen.queryByRole("dialog", { name: "Etapas do plano" })).not.toBeInTheDocument()
  })

  it("renderiza o conteúdo e a navegação entre telas", () => {
    renderizar()
    expect(screen.getByText("conteudo")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Voltar" })).toHaveAttribute("href", "/planos/p1/financeiro/sazonalidade")
    expect(screen.getByRole("button", { name: "Salvar e continuar" })).toBeInTheDocument()
  })
})

describe("shell na lista de planos", () => {
  beforeEach(() => {
    caminho.atual = "/planos"
  })
  afterEach(() => {
    caminho.atual = "/planos/p1/financeiro/dre-indicadores"
  })

  it("mostra só a marca e o tema, sem etapas, progresso nem botão Salvar", () => {
    renderizar()
    expect(screen.getByText("conteudo")).toBeInTheDocument()
    expect(screen.getByAltText("CriarCE")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Alternar tema" })).toBeInTheDocument()
    expect(screen.queryByRole("navigation", { name: "Etapas do plano" })).not.toBeInTheDocument()
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Salvar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Voltar" })).not.toBeInTheDocument()
  })

  it("não tem barra lateral nem menu do celular, e a marca fica à esquerda, uma vez só", () => {
    const { container } = renderizar()
    expect(container.querySelector("aside")).toBeNull()
    expect(screen.queryByRole("button", { name: "Abrir menu" })).not.toBeInTheDocument()
    expect(screen.getAllByText("Plano de Negócios")).toHaveLength(1)
    expect(screen.getByText("Plano de Negócios")).toHaveClass("font-bold")
    const topo = container.querySelector("header")!
    const filhos = [...topo.children]
    expect(filhos[0]).toContainElement(screen.getByAltText("CriarCE"))
    expect(filhos.at(-1)).toContainElement(screen.getByRole("link", { name: "Sair" }))
  })
})

describe("WizardNavigation", () => {
  beforeEach(() => push.mockClear())

  it("na última tela o botão Salvar grava e volta à lista de planos", async () => {
    const aoSalvar = vi.fn()
    render(<WizardNavigation slug="relatorio" planId="p1" aoSalvar={aoSalvar} />)
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(aoSalvar).toHaveBeenCalledOnce()
    expect(push).toHaveBeenCalledExactlyOnceWith("/planos")
    expect(screen.queryByRole("button", { name: "Salvar e continuar" })).not.toBeInTheDocument()
  })

  it("na última tela sem formulário (aoSalvar ausente) também volta à lista", async () => {
    render(<WizardNavigation slug="relatorio" planId="p1" />)
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(push).toHaveBeenCalledExactlyOnceWith("/planos")
  })

  it("com erro de validação (aoSalvar devolve false) não navega", async () => {
    render(<WizardNavigation slug="relatorio" planId="p1" aoSalvar={() => false} />)
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(push).not.toHaveBeenCalled()
  })

  it("nas demais telas Salvar e continuar vai para a próxima tela", async () => {
    render(<WizardNavigation slug="parecer" planId="p1" />)
    await userEvent.click(screen.getByRole("button", { name: "Salvar e continuar" }))
    expect(push).toHaveBeenCalledExactlyOnceWith("/planos/p1/relatorio")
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
