import { cloneElement, type ReactElement } from "react"
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import type { ResultadoPlano } from "@/engine"
import { TelaDreIndicadores } from "@/features/financeiro/components/TelaDreIndicadores"
import { planoPadrao } from "@/features/plano/schema"
import { formatarMoeda } from "@/lib/formatters"
import { usePlanStore } from "@/stores/usePlanStore"

vi.mock("next/navigation", () => ({
  usePathname: () => "/planos/p1/financeiro/dre-indicadores",
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))
// ResponsiveContainer mede 0x0 no jsdom; com tamanho fixo o gráfico renderiza sem avisos.
vi.mock("recharts", async (importar) => ({
  ...(await importar<typeof import("recharts")>()),
  ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
    cloneElement(children, { width: 600, height: 300 }),
}))

const limpo = (texto: string | null) => (texto ?? "").replace(/\s/g, " ")

const comResultado = (alterar: (r: ResultadoPlano) => void) => {
  const r = structuredClone(usePlanStore.getState().resultado!)
  alterar(r)
  act(() => usePlanStore.setState({ resultado: r }))
}

const abrir = () => render(<DashboardLayout><TelaDreIndicadores /></DashboardLayout>)
const kpi = (titulo: string) => within(screen.getByRole("region", { name: "Indicadores principais" })).getByText(titulo).closest("div")!.parentElement!

beforeEach(() => {
  usePlanStore.setState(usePlanStore.getInitialState())
  usePlanStore.getState().hidratar({ ...planoPadrao("Teste"), id: "p1" })
})

describe("DRE e indicadores", () => {
  it("o card Lucro líquido mostra o valor anual (mensal x 12)", () => {
    comResultado((r) => { r.dre.resultadoLiquido = 1000 })
    abrir()
    expect(limpo(kpi("Lucro líquido").textContent)).toContain(limpo(formatarMoeda(12000)))
  })

  it("lucro negativo recebe text-negativo", () => {
    comResultado((r) => { r.dre.resultadoLiquido = -500 })
    abrir()
    expect(screen.getByText(limpo(formatarMoeda(-6000)), { exact: false, selector: "p" })).toHaveClass("text-negativo")
  })

  it("a linha de custos variáveis começa recolhida e abre ao clicar", async () => {
    const user = userEvent.setup()
    abrir()
    const botao = screen.getByRole("button", { name: /2\. Custos Variáveis Totais/ })
    expect(botao).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByText("Comissões")).not.toBeInTheDocument()

    await user.click(botao)
    expect(botao).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText("Comissões")).toBeInTheDocument()
  })

  it("abre pelo teclado", async () => {
    const user = userEvent.setup()
    abrir()
    const botao = screen.getByRole("button", { name: /1\. Receita Total/ })
    botao.focus()
    await user.keyboard("{Enter}")
    expect(botao).toHaveAttribute("aria-expanded", "true")
  })

  it("TIR nula mostra Inferior a zero", () => {
    comResultado((r) => { r.indicadores.tir = null })
    abrir()
    expect(kpi("TIR")).toHaveTextContent("Inferior a zero")
  })

  it("TIR numérica aparece em percentual", () => {
    comResultado((r) => { r.indicadores.tir = 0.1234 })
    abrir()
    expect(kpi("TIR")).toHaveTextContent("12,34%")
  })

  it("payback acima de 60 meses mostra o texto da planilha", () => {
    comResultado((r) => { r.indicadores.paybackFinal = "Superior a 60 meses" })
    abrir()
    expect(kpi("Payback")).toHaveTextContent("Superior a 60 meses")
  })

  it("payback numérico aparece em meses", () => {
    comResultado((r) => { r.indicadores.paybackFinal = 18 })
    abrir()
    expect(kpi("Payback")).toHaveTextContent("18 meses")
  })

  it("plano vazio mostra n/d no ponto de equilíbrio", () => {
    abrir()
    expect(kpi("Ponto de equilíbrio")).toHaveTextContent("n/d")
  })

  it("tem alternativa em tabela para os gráficos e o quadro de cenários", () => {
    abrir()
    expect(screen.getByRole("table", { name: "Receita e lucro líquido por ano" })).toBeInTheDocument()
    expect(screen.getByRole("table", { name: "Composição dos custos mensais" })).toBeInTheDocument()
    const cenarios = screen.getByRole("table", { name: "Simulação de cenários" })
    expect(within(cenarios).getByText("Acréscimo de preço")).toBeInTheDocument()
  })
})


