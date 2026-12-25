import { cloneElement, type ReactElement } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { ComQuery } from "@/features/__tests__/com-query"
import { ChecklistCompletude } from "@/features/plano/components/ChecklistCompletude"
import { Relatorio } from "@/features/plano/components/Relatorio"
import { planoPadrao } from "@/features/plano/schema"
import { usePlanStore } from "@/stores/usePlanStore"
import { ETAPAS } from "@/lib/etapas"

vi.mock("next/navigation", () => ({
  usePathname: () => "/planos/p1/relatorio",
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))
// ResponsiveContainer mede 0x0 no jsdom; com tamanho fixo o gráfico renderiza sem avisos.
vi.mock("recharts", async (importar) => ({
  ...(await importar<typeof import("recharts")>()),
  ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
    cloneElement(children, { width: 600, height: 300 }),
}))

beforeEach(() => {
  usePlanStore.setState(usePlanStore.getInitialState())
  const plano = { ...planoPadrao("Plano Teste"), id: "p1" }
  plano.parecer = { texto: "Plano consistente, ajustar o preço." }
  usePlanStore.getState().hidratar(plano)
})
afterEach(() => vi.restoreAllMocks())

describe("Relatório", () => {
  it("mostra os títulos das etapas do plano e, de um plano já avaliado, o parecer do consultor", () => {
    render(<DashboardLayout><Relatorio /></DashboardLayout>, { wrapper: ComQuery })
    for (const { numero, nome } of ETAPAS.slice(0, 5)) {
      expect(screen.getByRole("heading", { level: 2, name: `Etapa ${numero} · ${nome}` })).toBeInTheDocument()
    }
    expect(screen.getByRole("heading", { level: 2, name: "Etapa 6 · Parecer do consultor" })).toBeInTheDocument()
    expect(screen.getByText("Plano consistente, ajustar o preço.")).toBeInTheDocument()
    expect(screen.getByText("Plano de Negócios")).toBeInTheDocument()
  })

  it("sem parecer do consultor, não fala dele", () => {
    const plano = usePlanStore.getState().plano!
    usePlanStore.getState().hidratar({ ...plano, parecer: { texto: " \n" } })
    render(<Relatorio />)
    expect(screen.getAllByRole("heading", { level: 2 }).filter((h) => h.textContent?.startsWith("Etapa"))).toHaveLength(5)
    expect(screen.queryByText(/consultor|parecer/i)).not.toBeInTheDocument()
  })

  it("dentro da avaliação do mentor, a capa não repete o título da tela", () => {
    render(<Relatorio leitura={usePlanStore.getState().plano!} />)
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
    expect(screen.getByText("Plano Teste")).toBeInTheDocument()
  })

  it("o endereço antigo do parecer leva ao relatório", async () => {
    const { default: config } = await import("../../../../next.config")
    expect(await config.redirects!()).toContainEqual({ source: "/planos/:id/parecer", destination: "/planos/:id/relatorio", permanent: false })
  })

  it("o botão Imprimir ou salvar PDF chama window.print", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined)
    render(<DashboardLayout><Relatorio /></DashboardLayout>, { wrapper: ComQuery })
    await userEvent.setup().click(screen.getByRole("button", { name: "Imprimir ou salvar PDF" }))
    expect(print).toHaveBeenCalledTimes(1)
  })

  it("inclui os indicadores de viabilidade e o DRE com o detalhe aberto", () => {
    render(<DashboardLayout><Relatorio /></DashboardLayout>, { wrapper: ComQuery })
    expect(screen.getByRole("table", { name: "Indicadores de viabilidade" })).toBeInTheDocument()
    expect(screen.getByRole("table", { name: "Realização do previsto" })).toBeInTheDocument()
    // Sempre aberta: não há o que acionar.
    expect(screen.getByRole("rowheader", { name: /1\. Receita Total/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Receita Total/ })).not.toBeInTheDocument()
  })

  it("a capa usa o nome do plano quando a empresa está em branco", () => {
    render(<DashboardLayout><Relatorio /></DashboardLayout>, { wrapper: ComQuery })
    expect(screen.getByRole("heading", { level: 1, name: "Plano Teste" })).toBeInTheDocument()
  })
})

describe("ChecklistCompletude", () => {
  it("lista telas pendentes com link para a tela", () => {
    render(<ChecklistCompletude />)
    expect(screen.getByRole("link", { name: /Sumário/ })).toHaveAttribute("href", "/planos/p1/sumario")
    expect(screen.getByText("Resumo do negócio")).toBeInTheDocument()
  })

  it("sem pendências mostra confirmação", () => {
    const plano = usePlanStore.getState().plano!
    usePlanStore.getState().hidratar({
      ...plano,
      sumario: { ...plano.sumario, resumoNegocio: "ok" },
      financeiro: {
        ...plano.financeiro,
        investimentoFixo: { ...plano.financeiro.investimentoFixo, maquinas: { ...plano.financeiro.investimentoFixo.maquinas, itens: [{ descricao: "a", valor: 1 }] } },
        faturamento: { ...plano.financeiro.faturamento, servicos: [{ descricao: "s", quantidade: 1, custoUnitario: 1, preco: 2 }] },
        custosFixos: { ...plano.financeiro.custosFixos, agua: 10 },
      },
    })
    render(<ChecklistCompletude />)
    expect(screen.getByText("Nenhuma pendência. O plano está completo.")).toBeInTheDocument()
  })
})


