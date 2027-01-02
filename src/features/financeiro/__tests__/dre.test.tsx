import { cloneElement, type ReactElement } from "react"
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { estiloCabecalho } from "@/components/ui/tabela"
import { ComQuery } from "@/features/__tests__/com-query"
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

const abrir = () => render(<DashboardLayout><TelaDreIndicadores /></DashboardLayout>, { wrapper: ComQuery })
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

  it("software no Simples entra na DRE com o DAS, não com imposto zero", async () => {
    const user = userEvent.setup()
    const f = usePlanStore.getState().plano!.financeiro
    act(() => usePlanStore.getState().atualizarSecao("financeiro", {
      ...f,
      faturamento: { ...f.faturamento, servicos: [{ descricao: "Aplicativo", quantidade: 1, custoUnitario: 0, preco: 30_000 }] },
      regimeTributario: {
        tipo: "SIMPLES",
        atividades: [{ atividade: "licenciamento ou cessão de direito de uso de programas de computação", receitaMensal: 30_000 }],
      },
    }))
    abrir()
    await user.click(screen.getByRole("button", { name: /2\. Custos Variáveis Totais/ }))
    expect(limpo(screen.getByRole("row", { name: /federais/i }).textContent)).toContain(limpo(formatarMoeda(5025)))
  })

  it("lucro negativo recebe text-negativo", () => {
    comResultado((r) => { r.dre.resultadoLiquido = -500 })
    abrir()
    expect(screen.getByText(limpo(formatarMoeda(-6000)), { exact: false, selector: "p" })).toHaveClass("text-negativo")
  })

  it("prejuízo que arredonda para zero não recebe text-negativo", () => {
    comResultado((r) => { r.dre.resultadoLiquido = -0.0001 })
    abrir()
    const valor = within(kpi("Lucro líquido")).getByText(limpo(formatarMoeda(0)), { exact: false, selector: "p" })
    expect(valor).not.toHaveClass("text-negativo")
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

  it("Enter e Espaço abrem e fecham a linha, e só os botões de abrir entram na ordem do Tab", async () => {
    const user = userEvent.setup()
    abrir()
    const tabela = screen.getByRole("table", { name: "DRE mensal" })
    const botoes = within(tabela).getAllByRole("button")
    expect([...tabela.querySelectorAll("*"), tabela].filter((e) => (e as HTMLElement).tabIndex >= 0)).toEqual(botoes)

    const [receita, custos] = botoes
    act(() => receita.focus())
    await user.tab()
    expect(custos).toHaveFocus()
    for (const [tecla, aberta] of [["{Enter}", true], [" ", false], [" ", true], ["{Enter}", false]] as const) {
      await user.keyboard(tecla)
      expect(custos).toHaveAttribute("aria-expanded", String(aberta))
      expect(custos.querySelector("svg")!.classList.contains("rotate-90")).toBe(aberta)
      expect(within(tabela).queryAllByText("Comissões")).toHaveLength(aberta ? 1 : 0)
    }
  })

  it("valor e percentual negativos ficam na cor do negativo, no grupo e no detalhe", async () => {
    const user = userEvent.setup()
    comResultado((r) => {
      const grupo = r.dre.linhas.find((l) => l.filhos?.length)!
      for (const l of [grupo, grupo.filhos![0]]) Object.assign(l, { valor: -1930, percentual: -0.1287 })
      Object.assign(grupo.filhos![1], { valor: 0, percentual: null })
    })
    abrir()
    const tabela = screen.getByRole("table", { name: "DRE mensal" })
    await user.click(within(tabela).getAllByRole("button")[0])
    const linhas = within(tabela).getAllByRole("row")
    for (const linha of linhas.slice(1, 3)) {
      const [valor, percentual] = within(linha).getAllByRole("cell")
      expect(limpo(valor.textContent)).toBe("-R$ 1.930,00")
      expect(valor.firstChild).toHaveClass("text-negativo")
      expect(percentual).toHaveTextContent("-12,87%")
      expect(percentual.firstChild).toHaveClass("text-negativo")
    }
    expect(within(linhas[3]).getAllByRole("cell")[1]).toHaveClass("text-texto-suave")
    expect(linhas[1]).toHaveClass("bg-superficie-elevada", "font-semibold")
    expect(within(linhas[2]).getByRole("rowheader")).toHaveClass("pl-10", "text-texto-suave")
  })

  it.each(["DRE mensal", "Indicadores de viabilidade", "Realização do previsto"])("%s usa o cabeçalho comum", (nome) => {
    abrir()
    const titulos = within(screen.getByRole("table", { name: nome })).getAllByRole("columnheader")
    for (const titulo of titulos) expect(titulo).toHaveClass(...estiloCabecalho.split(" "))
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

  it("cada gráfico traz a tabela equivalente à vista, com o nome em caption", () => {
    comResultado((r) => {
      for (const mes of r.sazonalidade.anos[0]) Object.assign(mes, { receita: 1000, resultadoLiquido: -500 })
    })
    abrir()
    for (const nome of ["Receita e lucro líquido por ano", "Composição dos custos mensais"]) {
      const tabela = screen.getByRole("table", { name: nome })
      expect(within(tabela).getByText(nome).tagName).toBe("CAPTION")
      // À vista na tela, oculta só no papel: o PDF mantém o desenho atual.
      expect(tabela.closest(".sr-only")).toBeNull()
      expect(tabela.closest(".print\\:sr-only")).not.toBeNull()
    }
    const [receita, lucro] = within(screen.getByRole("row", { name: /^Ano 1/ })).getAllByRole("cell")
    expect(limpo(receita.textContent)).toBe("R$ 12.000,00")
    expect(limpo(lucro.textContent)).toBe("-R$ 6.000,00")
    expect(lucro.firstChild).toHaveClass("text-negativo")
  })

  it("o gráfico anual tem os anos embaixo, valores no formato compacto e a linha do zero", () => {
    comResultado((r) => {
      for (const mes of r.sazonalidade.anos.flat()) Object.assign(mes, { receita: 50_000, resultadoLiquido: -10_000 })
    })
    abrir()
    const secao = screen.getByRole("region", { name: "Receita e lucro nos 5 anos" })
    const textos = [...secao.querySelectorAll("svg text")].map((t) => limpo(t.textContent))
    expect(textos).toEqual(expect.arrayContaining(["Ano 1", "Ano 5", "0", "600 mil"]))
    expect(secao.querySelector(".recharts-reference-line-line")).toHaveAttribute("stroke", "var(--borda)")
  })

  it.each([
    ["sem prejuízo", [100, 100, 100, 100, 100], ["Receita", "Lucro líquido"]],
    ["valores zerados", [0, 0, 0, 0, 0], ["Receita", "Lucro líquido"]],
    ["resíduo que arredonda para zero", [-0.0001, 0, 0, 0, 0], ["Receita", "Lucro líquido"]],
    ["prejuízo em um ano", [-100, 100, 100, 100, 100], ["Receita", "Lucro líquido", "Prejuízo"]],
    ["prejuízo em todos os anos", [-100, -100, -100, -100, -100], ["Receita", "Prejuízo"]],
  ])("a legenda do gráfico anual com %s", (_, lucros, esperada) => {
    comResultado((r) => r.sazonalidade.anos.forEach((meses, i) => meses.forEach((mes) => Object.assign(mes, { receita: 1000, resultadoLiquido: lucros[i] }))))
    abrir()
    const secao = within(screen.getByRole("region", { name: "Receita e lucro nos 5 anos" }))
    // O "print:flex" só existe no papel, que mantém a legenda anterior.
    const itens = secao.getAllByRole("listitem").filter((item) => !item.classList.contains("hidden"))
    expect(itens.map((item) => item.textContent)).toEqual(esperada)
    expect(secao.getByText(/Lucro negativo aparece como prejuízo, abaixo da linha do zero\./)).toBeInTheDocument()
  })

  it("mostra o quadro de cenários", () => {
    abrir()
    const cenarios = screen.getByRole("table", { name: "Simulação de cenários" })
    expect(within(cenarios).getByText("Acréscimo de preço")).toBeInTheDocument()
  })

  it("a legenda do gráfico anual distingue receita de lucro pela cor", () => {
    abrir()
    const quadrado = (rotulo: string) => screen.getByText(rotulo, { selector: "li" }).querySelector("[aria-hidden]")
    expect(quadrado("Receita")).toHaveClass("bg-serie-receita")
    expect(quadrado("Lucro líquido")).toHaveClass("bg-positivo")
  })

  describe("indicadores", () => {
    const tabela = () => screen.getByRole("table", { name: "Indicadores de viabilidade" })
    const celula = (rotulo: string) => within(tabela()).getByRole("row", { name: new RegExp(rotulo) })

    const comNegocio = () =>
      act(() => {
        const { financeiro } = usePlanStore.getState().plano!
        usePlanStore.getState().atualizarSecao("financeiro", {
          ...financeiro,
          investimentoFixo: { ...financeiro.investimentoFixo, outros: { itens: [{ descricao: "Reforma", valor: 20000, taxaDepreciacao: 0 }] } },
          faturamento: { ...financeiro.faturamento, produtos: [{ descricao: "Item", quantidade: 100, custoUnitario: 20, preco: 100 }] },
        })
      })

    it("lista VPL, equilíbrio, rentabilidade, endividamento, ciclo, estoque e a realização do previsto", () => {
      abrir()
      for (const rotulo of [
        "Valor presente líquido", "Taxa interna de retorno", "Ponto de equilíbrio operacional, mensal", "Ponto de equilíbrio financeiro, diário",
        "Ponto de equilíbrio econômico, mensal", "Lucratividade média", "Rentabilidade média", "Rentabilidade em 60 meses",
        "Grau de endividamento", "Capital de giro pelo ciclo financeiro", "Rotação do estoque", "Payback operacional", "Payback final",
      ]) expect(within(tabela()).getByRole("row", { name: new RegExp(rotulo) })).toBeInTheDocument()
      const realizacao = screen.getByRole("table", { name: "Realização do previsto" })
      expect(within(realizacao).getAllByRole("columnheader")).toHaveLength(5)
      expect(within(realizacao).getByRole("row", { name: /Rentabilidade/ })).toBeInTheDocument()
    })

    it("valores nulos aparecem como n/d e TIR nula como Inferior a zero", () => {
      comResultado((r) => {
        r.indicadores.rotacaoEstoque = null
        r.indicadores.grauEndividamento = null
        r.indicadores.pontoEquilibrio.economicoDiario = null
        r.indicadores.tir = null
        r.indicadores.realizacao[0].lucratividade = null
      })
      abrir()
      expect(celula("Rotação do estoque")).toHaveTextContent("n/d")
      expect(celula("Grau de endividamento")).toHaveTextContent("n/d")
      expect(celula("Ponto de equilíbrio econômico, diário")).toHaveTextContent("n/d")
      expect(celula("Taxa interna de retorno")).toHaveTextContent("Inferior a zero")
      expect(within(screen.getByRole("table", { name: "Realização do previsto" })).getByRole("row", { name: /Lucratividade/ })).toHaveTextContent("n/d")
    })

    it("payback aparece como o motor devolve", () => {
      comResultado((r) => { r.indicadores.paybackOperacional = "Superior a 60 meses"; r.indicadores.paybackFinal = 18 })
      abrir()
      expect(celula("Payback operacional")).toHaveTextContent("Superior a 60 meses")
      expect(celula("Payback final")).toHaveTextContent("18 meses")
    })

    it("alterar a TMA nos parâmetros muda o VPL exibido e grava a seção financeiro", async () => {
      const user = userEvent.setup()
      comNegocio()
      abrir()
      const antes = limpo(celula("Valor presente líquido").textContent)

      const campo = screen.getByRole("textbox", { name: /Taxa mínima de atratividade/ })
      await user.clear(campo)
      await user.type(campo, "30")
      await user.tab()

      expect(usePlanStore.getState().plano!.financeiro.indicadores.tma).toBeCloseTo(0.3)
      expect(limpo(celula("Valor presente líquido").textContent)).not.toBe(antes)
    })

    it("trocar o método do capital de giro grava a escolha", async () => {
      const user = userEvent.setup()
      abrir()
      await user.selectOptions(screen.getByRole("combobox", { name: "Método do capital de giro" }), "SALDO_BALANCO")
      expect(usePlanStore.getState().plano!.financeiro.indicadores.capitalGiro).toBe("SALDO_BALANCO")
    })
  })
})
