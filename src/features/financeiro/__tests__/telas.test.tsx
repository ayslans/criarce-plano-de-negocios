import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { ProvedorLeitura } from "@/components/shared/contexto-rascunho"
import { ComQuery } from "@/features/__tests__/com-query"
import { estiloCabecalho } from "@/components/ui/tabela"
import { FormularioCustos } from "@/features/financeiro/components/FormularioCustos"
import { FormularioFaturamento } from "@/features/financeiro/components/FormularioFaturamento"
import { FormularioFinanciamento } from "@/features/financeiro/components/FormularioFinanciamento"
import { FormularioInvestimentos } from "@/features/financeiro/components/FormularioInvestimentos"
import { FormularioMaoDeObra } from "@/features/financeiro/components/FormularioMaoDeObra"
import { FormularioSazonalidade } from "@/features/financeiro/components/FormularioSazonalidade"
import { FormularioTributos } from "@/features/financeiro/components/FormularioTributos"
import { planoPadrao } from "@/features/plano/schema"
import { formatarMoeda } from "@/lib/formatters"
import { usePlanStore } from "@/stores/usePlanStore"

const caminho = vi.hoisted(() => ({ atual: "/planos/p1/financeiro/investimentos" }))
vi.mock("next/navigation", () => ({
  usePathname: () => caminho.atual,
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const emTela = (tela: ReactNode, slug: string) => {
  caminho.atual = `/planos/p1/financeiro/${slug}`
  return render(<DashboardLayout>{tela}</DashboardLayout>, { wrapper: ComQuery })
}

const limpo = (texto: string | null) => (texto ?? "").replace(/\s/g, " ")
const financeiro = () => usePlanStore.getState().plano!.financeiro
const resultado = () => usePlanStore.getState().resultado!

const definirFinanceiro = (alterar: (f: ReturnType<typeof financeiro>) => ReturnType<typeof financeiro>) =>
  act(() => usePlanStore.getState().atualizarSecao("financeiro", alterar(financeiro())))

beforeEach(() => {
  usePlanStore.setState(usePlanStore.getInitialState())
  usePlanStore.getState().hidratar({ ...planoPadrao("Teste"), id: "p1" })
})

describe("Investimentos", () => {
  it("adicionar máquina de R$ 10.000,00 atualiza o total do investimento fixo", async () => {
    const user = userEvent.setup()
    emTela(<FormularioInvestimentos />, "investimentos")

    await user.click(screen.getByRole("button", { name: "Adicionar máquina" }))
    await user.type(screen.getByRole("textbox", { name: "Valor, Máquina 1" }), "10000")
    await user.tab()

    const total = screen.getByRole("row", { name: /Total investimento fixo/ })
    expect(limpo(total.textContent)).toContain(limpo(formatarMoeda(10000)))
    expect(resultado().investimento.totalFixo).toBe(10000)
  })

  it("prazos de venda e compra são percentuais de 0 a 100 no domínio", async () => {
    const user = userEvent.setup()
    emTela(<FormularioInvestimentos />, "investimentos")

    const campo = screen.getByRole("textbox", { name: "Vendas a prazo (% das vendas)" })
    await user.click(campo)
    await user.clear(campo)
    await user.type(campo, "40")
    await user.tab()

    expect(financeiro().prazosEstoques.percentualPrazoVenda).toBe(40)
    expect(limpo((campo as HTMLInputElement).value)).toBe("40,00%")
  })
})

describe("Mão de obra", () => {
  it("o total com encargos vem do motor", async () => {
    const user = userEvent.setup()
    emTela(<FormularioMaoDeObra />, "mao-de-obra")

    await user.click(screen.getByRole("button", { name: "Adicionar funcionário" }))
    await user.type(screen.getByRole("textbox", { name: "Quantidade, Funcionário 1" }), "2")
    await user.type(screen.getByRole("textbox", { name: "Salário, Funcionário 1" }), "2000")
    await user.tab()

    const total = resultado().pessoal.totalMaoDeObra
    expect(total).toBeGreaterThanOrEqual(4000)
    const linha = screen.getByRole("row", { name: /Total com encargos/ })
    expect(limpo(linha.textContent)).toContain(limpo(formatarMoeda(total)))
  })
})

describe("Faturamento", () => {
  it("o total de vendas vem do motor", async () => {
    const user = userEvent.setup()
    emTela(<FormularioFaturamento />, "faturamento")

    await user.click(screen.getByRole("button", { name: "Adicionar produto" }))
    await user.type(screen.getByRole("textbox", { name: "Quantidade, Produto 1" }), "10")
    await user.type(screen.getByRole("textbox", { name: "Preço de venda, Produto 1" }), "50")
    await user.tab()

    const linha = screen.getByRole("row", { name: /Total do faturamento/ })
    expect(limpo(linha.textContent)).toContain(limpo(formatarMoeda(500)))
  })
})

describe("Custos", () => {
  it("linha nova entra no fim, vazia, com o foco no primeiro campo e os totais à direita", async () => {
    const user = userEvent.setup()
    emTela(<FormularioCustos />, "custos")

    const adicionar = screen.getByRole("button", { name: "Adicionar custo variável" })
    await user.click(adicionar)
    await user.type(screen.getByRole("textbox", { name: "Descrição, Custo variável 1" }), "Frete")
    await user.click(adicionar)

    const nova = screen.getByRole("textbox", { name: "Descrição, Custo variável 2" })
    expect(nova).toHaveFocus()
    expect(nova).toHaveValue("")
    expect(screen.getByRole("textbox", { name: "Descrição, Custo variável 1" })).toHaveValue("Frete")
    const valor = screen.getByRole("textbox", { name: "Valor mensal, Custo variável 2" })
    expect(limpo((valor as HTMLInputElement).value)).toBe(limpo(formatarMoeda(0)))
    expect(valor).toHaveClass("min-h-11", "text-right")

    expect(adicionar).toHaveClass("h-11")
    expect(screen.getByRole("button", { name: "Remover Custo variável 2" })).toHaveClass("size-11")
    const totais = screen.getByRole("table", { name: "Totais de Outros custos variáveis" })
    expect(totais).toHaveClass("ml-auto")
    expect(within(totais).getByRole("cell")).toHaveClass("text-right", "whitespace-nowrap")
  })

  it("valor negativo não grava e a tela mostra Não salvo", async () => {
    const user = userEvent.setup()
    emTela(<FormularioCustos />, "custos")

    const agua = screen.getByRole("textbox", { name: "Água" })
    await user.click(agua)
    await user.clear(agua)
    await user.type(agua, "-300")
    await user.tab()

    expect(financeiro().custosFixos.agua).toBe(0)
    expect(screen.getByRole("status")).toHaveTextContent("Não salvo")
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Água" })).toHaveAttribute("aria-invalid", "true"))
  })

  it.each([
    ["texto que não é número", "abc"],
    ["valor fora do limite", "-300"],
    ["sinal sem número", "-"],
  ])("erro na célula, %s: o campo aponta para a mensagem, com ícone e contorno de 2 px", async (_, texto) => {
    const user = userEvent.setup()
    emTela(<FormularioInvestimentos />, "investimentos")
    await user.click(screen.getByRole("button", { name: "Adicionar máquina" }))
    const campo = screen.getByRole("textbox", { name: "Valor, Máquina 1" })
    await user.click(campo)
    await user.clear(campo)
    await user.type(campo, texto)
    await user.tab()

    const mensagem = await screen.findByText("Informe um valor válido dentro do limite permitido.")
    const alerta = mensagem.closest("[role=alert]")!
    expect(campo).toHaveAttribute("aria-invalid", "true")
    expect(campo).toHaveAttribute("aria-describedby", alerta.id)
    expect(campo).toHaveClass("aria-invalid:border-2", "aria-invalid:border-negativo")
    expect(campo.closest("td")).toContainElement(alerta as HTMLElement)
    expect(alerta).toHaveClass("font-semibold")
    expect(alerta.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
  })

  it("corrigir o valor volta a gravar", async () => {
    const user = userEvent.setup()
    emTela(<FormularioCustos />, "custos")
    const agua = screen.getByRole("textbox", { name: "Água" })

    await user.click(agua)
    await user.clear(agua)
    await user.type(agua, "-300")
    await user.tab()
    expect(screen.getByRole("status")).toHaveTextContent("Não salvo")
    await user.click(agua)
    await user.clear(agua)
    await user.type(agua, "300")
    await user.tab()

    expect(financeiro().custosFixos.agua).toBe(300)
    expect(screen.getByRole("status")).not.toHaveTextContent("Não salvo")
  })
})

describe("Rascunho inválido e autosave", () => {
  it("o autosave concluir não apaga Não salvo enquanto o valor inválido continua na tela", async () => {
    const user = userEvent.setup()
    emTela(<FormularioCustos />, "custos")
    const agua = screen.getByRole("textbox", { name: "Água" })
    const digitar = async (texto: string) => {
      await user.click(agua)
      await user.clear(agua)
      await user.type(agua, texto)
      await user.tab()
    }

    await digitar("100")
    await digitar("-300")
    expect(screen.getByRole("status")).toHaveTextContent("Não salvo")

    act(() => {
      const { plano, marcarSalvando, marcarSalvo } = usePlanStore.getState()
      marcarSalvando()
      marcarSalvo(plano!.id, "financeiro", { dados: plano!.financeiro })
    })
    expect(screen.getByRole("status")).toHaveTextContent("Não salvo")

    await digitar("200")
    expect(screen.getByRole("status")).not.toHaveTextContent("Não salvo")
    expect(financeiro().custosFixos.agua).toBe(200)
  })
})

describe("Tributos", () => {
  it("com faturamento acima do limite do MEI a coluna mostra o motivo do veto", () => {
    definirFinanceiro((f) => ({
      ...f,
      faturamento: { ...f.faturamento, produtos: [{ descricao: "Item", quantidade: 1, custoUnitario: 0, preco: 10_000 }] },
    }))
    emTela(<FormularioTributos />, "tributos")

    expect(screen.getByText(/FATURAMENTO EXCEDE O PERMITIDO.*81\.000,00/)).toBeInTheDocument()
    expect(screen.queryByText(/4\.800\.000,00/)).not.toBeInTheDocument()
  })

  it("atividade de software no Simples mostra o DAS, sem #REF!", () => {
    definirFinanceiro((f) => ({
      ...f,
      faturamento: { ...f.faturamento, servicos: [{ descricao: "Aplicativo", quantidade: 1, custoUnitario: 0, preco: 30_000 }] },
      regimeTributario: {
        tipo: "SIMPLES",
        atividades: [{ atividade: "licenciamento ou cessão de direito de uso de programas de computação", receitaMensal: 30_000 }],
      },
    }))
    emTela(<FormularioTributos />, "tributos")

    const das = screen.getByRole("row", { name: /o valor do DAS/ })
    expect(limpo(das.textContent)).toContain(limpo(formatarMoeda(5025)))
    expect(screen.queryByText(/#REF!/)).not.toBeInTheDocument()
  })

  it("trocar o regime grava o tipo escolhido e preserva as atividades", async () => {
    const user = userEvent.setup()
    definirFinanceiro((f) => ({ ...f, regimeTributario: { tipo: "SIMPLES", atividades: [{ atividade: "Comércio", receitaMensal: 1000 }] } }))
    emTela(<FormularioTributos />, "tributos")

    await user.selectOptions(screen.getByRole("combobox", { name: "Regime tributário" }), "PRESUMIDO")

    const regime = financeiro().regimeTributario
    expect(regime.tipo).toBe("PRESUMIDO")
    expect(regime.atividades).toEqual([{ atividade: "Comércio", receitaMensal: 1000 }])
  })

  const comFaturamento = (receitas: number[], tipo: "SIMPLES" | "MEI" = "SIMPLES") =>
    definirFinanceiro((f) => ({
      ...f,
      faturamento: { ...f.faturamento, produtos: [{ descricao: "Item", quantidade: 1, custoUnitario: 0, preco: 10_000 }] },
      regimeTributario: {
        ...(tipo === "MEI" ? { tipo, ocupacao: "" } : { tipo }),
        atividades: receitas.map((receitaMensal) => ({ atividade: "Comércio" as const, receitaMensal })),
      },
    }))
  const SOMA_ATIVIDADES = () => financeiro().regimeTributario.atividades.reduce((s, a) => s + a.receitaMensal, 0)

  it("avisa quando a receita das atividades difere do faturamento e o botão reparte na mesma proporção", async () => {
    const user = userEvent.setup()
    comFaturamento([1000, 3000])
    emTela(<FormularioTributos />, "tributos")

    const aviso = screen.getByRole("note", { name: "Receita das atividades difere do faturamento" })
    expect(aviso).toHaveTextContent("é diferente do faturamento do plano")
    expect(aviso).toHaveTextContent(limpo(formatarMoeda(10_000)))
    await user.click(within(aviso).getByRole("button", { name: "Usar o faturamento" }))

    expect(financeiro().regimeTributario.atividades.map((a) => a.receitaMensal)).toEqual([2500, 7500])
    expect(SOMA_ATIVIDADES()).toBe(10_000)
    expect(screen.queryByText(/é diferente do faturamento do plano/)).not.toBeInTheDocument()
  })

  it("sem atividades o botão cria uma de Comércio com o faturamento", async () => {
    const user = userEvent.setup()
    comFaturamento([])
    emTela(<FormularioTributos />, "tributos")

    await user.click(screen.getByRole("button", { name: "Usar o faturamento" }))
    expect(financeiro().regimeTributario.atividades).toEqual([{ atividade: "Comércio", receitaMensal: 10_000 }])
  })

  it("não avisa quando as receitas batem nem no MEI", () => {
    comFaturamento([4000, 6000])
    const { unmount } = emTela(<FormularioTributos />, "tributos")
    expect(screen.queryByText(/é diferente do faturamento do plano/)).not.toBeInTheDocument()
    unmount()

    comFaturamento([1], "MEI")
    emTela(<FormularioTributos />, "tributos")
    expect(screen.queryByText(/é diferente do faturamento do plano/)).not.toBeInTheDocument()
  })
})

describe("Financiamento", () => {
  it("mostra a parcela calculada pelo motor", async () => {
    const user = userEvent.setup()
    emTela(<FormularioFinanciamento />, "financiamento")

    await user.type(screen.getByRole("textbox", { name: "Valor financiado" }), "12000")
    await user.type(screen.getByRole("textbox", { name: "Prazo (meses)" }), "12")
    await user.tab()

    const parcela = resultado().financiamento.parcela
    expect(parcela).toBeGreaterThan(1000)
    const regiao = screen.getByRole("region", { name: "Resumo do financiamento" })
    expect(limpo(regiao.textContent)).toContain(limpo(formatarMoeda(parcela)))
  })
})

describe("Sazonalidade", () => {
  it("replicar o Ano 1 com 5% copia índice e estágio e soma 0,05 à variação do custo fixo", async () => {
    const user = userEvent.setup()
    definirFinanceiro((f) => {
      const anos = f.sazonalidade.anos.map((ano, i) => (i === 0 ? { ...ano, indice: ano.indice.map((v) => v + 0.1) } : ano))
      return { ...f, sazonalidade: { anos } }
    })
    const antes = financeiro().sazonalidade.anos[2].variacaoCustoFixo
    emTela(<FormularioSazonalidade />, "sazonalidade")

    const reajuste = screen.getByRole("textbox", { name: "Reajuste do custo fixo" })
    await user.click(reajuste)
    await user.clear(reajuste)
    await user.type(reajuste, "5")
    await user.tab()
    await user.click(screen.getByRole("button", { name: "Replicar Ano 1 com reajuste de 5%" }))

    const { anos } = financeiro().sazonalidade
    expect(anos[2].indice).toEqual(anos[0].indice)
    expect(anos[2].estagio).toEqual(anos[0].estagio)
    expect(anos[2].variacaoCustoFixo).toBeCloseTo(antes + 0.05, 10)
  })

  it("estágio inválido mantém o valor anterior e mostra o erro até a nova edição", async () => {
    const user = userEvent.setup()
    emTela(<FormularioSazonalidade />, "sazonalidade")
    const campo = screen.getByRole("textbox", { name: "Estágio, Mês 1" })
    const antes = financeiro().sazonalidade.anos[0].estagio[0]
    await user.click(campo)
    await user.clear(campo)
    await user.type(campo, "N")
    expect(campo).toHaveAttribute("aria-invalid", "false")
    await user.type(campo, "X")
    await user.tab()

    expect(financeiro().sazonalidade.anos[0].estagio[0]).toBe(antes)
    expect(campo).toHaveAttribute("aria-invalid", "true")
    expect(campo).toHaveAccessibleDescription("Informe um valor válido dentro do limite permitido.")
    await user.click(campo)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("mostra uma aba por ano", () => {
    emTela(<FormularioSazonalidade />, "sazonalidade")
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Ano 1", "Ano 2", "Ano 3", "Ano 4", "Ano 5"])
  })

  it.each(["{Enter}", " "])("na edição, as setas percorrem os anos e a tecla %j abre o escolhido", async (tecla) => {
    const user = userEvent.setup()
    emTela(<FormularioSazonalidade />, "sazonalidade")
    const aba = (ano: number) => screen.getByRole("tab", { name: `Ano ${ano}` })
    act(() => aba(1).focus())
    await user.keyboard("{ArrowRight}")
    expect(aba(2)).toHaveFocus()
    await user.keyboard(tecla)
    expect(aba(2)).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("textbox", { name: "Variação do custo fixo, Ano 2" })).toBeEnabled()
    await user.keyboard("{ArrowLeft}")
    expect(aba(1)).toHaveFocus()
  })
})

describe("EditableTable", () => {
  it("seta para baixo move o foco para a célula de baixo e Enter edita", async () => {
    const user = userEvent.setup()
    emTela(<FormularioInvestimentos />, "investimentos")
    const adicionar = screen.getByRole("button", { name: "Adicionar máquina" })
    await user.click(adicionar)
    await user.click(adicionar)

    const celulas = within(screen.getByRole("grid", { name: "Máquinas" })).getAllByRole("gridcell")
    // Três células por linha: descrição, valor e remover.
    act(() => celulas[0].focus())
    await user.keyboard("{ArrowDown}")
    expect(celulas[3]).toHaveFocus()

    await user.keyboard("{ArrowRight}")
    expect(celulas[4]).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(screen.getByRole("textbox", { name: "Valor, Máquina 2" })).toHaveFocus()

    await user.keyboard("{Escape}")
    expect(celulas[4]).toHaveFocus()
  })

  it("o teclado percorre a grade, edita e volta à célula, com uma célula por vez na ordem do Tab", async () => {
    const user = userEvent.setup()
    emTela(<FormularioCustos />, "custos")
    const adicionar = screen.getByRole("button", { name: "Adicionar comissão" })
    await user.click(adicionar)
    await user.click(adicionar)
    const grade = screen.getByRole("grid", { name: "Comissões" })
    // Quatro células por linha: descrição, dois percentuais e remover.
    const celulas = within(grade).getAllByRole("gridcell")
    const naCelula = (indice: number) => {
      expect(celulas[indice]).toHaveFocus()
      expect(celulas[indice]).toHaveClass("focus-visible:outline-2", "focus-visible:-outline-offset-2", "focus-visible:outline-foco")
      expect([...grade.querySelectorAll("td, input, button")].filter((e) => (e as HTMLElement).tabIndex === 0)).toEqual([celulas[indice]])
    }
    const campo = (nome: string) => screen.getByRole("textbox", { name: nome })

    act(() => celulas[0].focus())
    for (const [tecla, indice] of [
      ["{ArrowUp}", 0], ["{ArrowLeft}", 0], ["{ArrowRight}", 1], ["{ArrowDown}", 5], ["{ArrowDown}", 5],
      ["{End}", 7], ["{ArrowRight}", 7], ["{Home}", 4], ["{ArrowUp}", 0], ["{ArrowRight}", 1],
    ] as const) {
      await user.keyboard(tecla)
      naCelula(indice)
    }

    for (const [editar, sair] of [["{Enter}", "{Escape}"], ["{F2}", "{Enter}"]]) {
      await user.keyboard(editar)
      expect(campo("Parte do faturamento, Comissão 1")).toHaveFocus()
      await user.keyboard(sair)
      naCelula(1)
    }

    await user.keyboard("{Enter}{ArrowDown}")
    naCelula(5)
    await user.keyboard("{F2}{ArrowUp}")
    naCelula(1)
  })

  it("Enter na célula de remover só leva ao botão, Esc volta e as setas seguem a coluna", async () => {
    const user = userEvent.setup()
    emTela(<FormularioInvestimentos />, "investimentos")
    const adicionar = screen.getByRole("button", { name: "Adicionar máquina" })
    await user.click(adicionar)
    await user.click(adicionar)
    const celulas = within(screen.getByRole("grid", { name: "Máquinas" })).getAllByRole("gridcell")

    act(() => celulas[2].focus())
    await user.keyboard("{Enter}")
    expect(screen.getByRole("button", { name: "Remover Máquina 1" })).toHaveFocus()
    await user.keyboard("{Escape}")
    expect(celulas[2]).toHaveFocus()
    await user.keyboard("{Enter}{ArrowDown}")
    expect(celulas[5]).toHaveFocus()
  })

  it("Enter no botão de remover remove a linha", async () => {
    const user = userEvent.setup()
    emTela(<FormularioInvestimentos />, "investimentos")
    await user.click(screen.getByRole("button", { name: "Adicionar máquina" }))

    act(() => screen.getByRole("button", { name: "Remover Máquina 1" }).focus())
    await user.keyboard("{Enter}")

    expect(screen.queryByRole("button", { name: "Remover Máquina 1" })).not.toBeInTheDocument()
  })
})

describe("Tabelas: cabeçalho e valores", () => {
  it.each([
    { tela: <FormularioCustos />, slug: "custos", nome: "Cartões" },
    { tela: <FormularioSazonalidade />, slug: "sazonalidade", nome: "Meses do Ano 1" },
    { tela: <FormularioTributos />, slug: "tributos", nome: "Comparação dos regimes" },
  ])("$nome usa o cabeçalho comum", async ({ tela, slug, nome }) => {
    definirFinanceiro((f) => ({ ...f, outrosCustosVariaveis: { ...f.outrosCustosVariaveis, cartoes: [{ descricao: "Crédito", percentualFaturamento: 0.1, percentualComissao: 0.02 }] } }))
    emTela(tela, slug)
    const titulos = [...document.querySelectorAll(`table[aria-label="${nome}"] thead th`)]
    expect(titulos.length).toBeGreaterThan(1)
    for (const titulo of titulos) expect(titulo).toHaveClass(...estiloCabecalho.split(" "))
  })

  it("na Sazonalidade e nos totais, o prejuízo fica na cor do negativo, e o zero não", () => {
    definirFinanceiro((f) => ({ ...f, custosFixos: { ...f.custosFixos, agua: 1930 } }))
    emTela(<FormularioSazonalidade />, "sazonalidade")
    const grade = screen.getByRole("grid", { name: "Meses do Ano 1" })
    const [, , , receita, prejuizo, lucratividade] = within(within(grade).getAllByRole("row")[1]).getAllByRole("gridcell")
    expect(limpo(receita.textContent)).toBe("R$ 0,00")
    expect(receita.querySelector(".text-negativo")).toBeNull()
    expect(limpo(prejuizo.textContent)).toBe("-R$ 1.930,00")
    expect(prejuizo.querySelector(".text-negativo")).toHaveTextContent("1.930,00")
    expect(lucratividade).toHaveTextContent("n/d")
    const total = within(screen.getByRole("table", { name: "Totais de Meses do Ano 1" })).getByRole("cell")
    expect(total.querySelector(".text-negativo")).toHaveTextContent(/^-R\$/)
  })
})

describe("Comparação dos regimes", () => {
  it("imposto e percentual negativos ficam na cor do negativo", () => {
    const r = structuredClone(resultado())
    Object.assign(r.tributos.simples, { vetado: false, totalImpostos: -3600, percentual: -0.072 })
    act(() => usePlanStore.setState({ resultado: r }))
    emTela(<FormularioTributos />, "tributos")
    const tabela = screen.getByRole("table", { name: "Comparação dos regimes" })
    for (const texto of [/^-R\$\s3\.600,00$/, /^-7,20%$/]) expect(within(tabela).getByText(texto)).toHaveClass("text-negativo")
  })
})

describe("EditableTable: foco depois de remover", () => {
  const comTresMaquinas = async (user: ReturnType<typeof userEvent.setup>) => {
    emTela(<FormularioInvestimentos />, "investimentos")
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole("button", { name: "Adicionar máquina" }))
  }
  const remover = async (user: ReturnType<typeof userEvent.setup>, linha: number) => {
    act(() => screen.getByRole("button", { name: `Remover Máquina ${linha}` }).focus())
    await user.keyboard("{Enter}")
  }

  it("na grade, vai à célula da linha que tomou o lugar, à última ou ao botão de adicionar", async () => {
    const user = userEvent.setup()
    await comTresMaquinas(user)
    const celulaDeRemover = (linha: number) => screen.getByRole("button", { name: `Remover Máquina ${linha}` }).closest("td")
    await remover(user, 1)
    expect(celulaDeRemover(1)).toHaveFocus()
    await remover(user, 2)
    expect(celulaDeRemover(1)).toHaveFocus()
    await remover(user, 1)
    expect(screen.getByRole("button", { name: "Adicionar máquina" })).toHaveFocus()
  })

  it("em blocos, vai à linha vizinha, e o Tab segue para o primeiro campo dela", async () => {
    const user = userEvent.setup()
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300)
    vi.stubGlobal("ResizeObserver", class {
      constructor(private avisar: () => void) {}
      observe = () => this.avisar()
      disconnect = () => {}
    })
    try {
      await comTresMaquinas(user)
      await remover(user, 3)
      expect(screen.getByRole("button", { name: "Remover Máquina 2" }).closest("tr")).toHaveFocus()
      await user.tab()
      expect(screen.getByRole("textbox", { name: "Descrição, Máquina 2" })).toHaveFocus()
    } finally {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    }
  })
})

describe("EditableTable: sem itens, limite e pausa", () => {
  const comCartoes = (quantidade: number) =>
    definirFinanceiro((f) => ({
      ...f,
      outrosCustosVariaveis: {
        ...f.outrosCustosVariaveis,
        cartoes: Array.from({ length: quantidade }, () => ({ descricao: "Crédito", percentualFaturamento: 0.1, percentualComissao: 0.02 })),
      },
    }))

  it("sem itens, mostra a caixa tracejada, o botão logo abaixo e os totais zerados", () => {
    emTela(<FormularioCustos />, "custos")
    const totais = screen.getByRole("table", { name: "Totais de Cartões" })
    const vazio = within(totais.parentElement!).getByText("Nenhum item adicionado.")
    expect(vazio).toHaveClass("border", "border-dashed", "border-borda")
    expect(vazio.nextElementSibling).toContainElement(screen.getByRole("button", { name: "Adicionar cartão" }))
    expect(limpo(within(totais).getByRole("cell").textContent)).toBe("R$ 0,00")
  })

  it("no limite de linhas, adicionar fica desabilitado até remover uma", async () => {
    const user = userEvent.setup()
    comCartoes(8)
    emTela(<FormularioCustos />, "custos")
    const adicionar = screen.getByRole("button", { name: "Adicionar cartão" })
    expect(adicionar).toBeDisabled()
    await user.click(screen.getByRole("button", { name: "Remover Cartão 8" }))
    expect(adicionar).toBeEnabled()
  })

  it("com a edição pausada, os campos são só para leitura, e adicionar e remover ficam desabilitados", () => {
    comCartoes(1)
    emTela(<ProvedorLeitura value><FormularioCustos /></ProvedorLeitura>, "custos")
    const campos = within(screen.getByRole("grid", { name: "Cartões" })).getAllByRole("textbox")
    expect(campos).toHaveLength(3)
    for (const campo of campos) expect(campo).toHaveAttribute("readonly")
    expect(screen.getByRole("button", { name: "Remover Cartão 1" })).toBeDisabled()
    for (const botao of screen.getAllByRole("button", { name: /^Adicionar/ })) expect(botao).toBeDisabled()
  })
})

describe("EditableTable em blocos", () => {
  const medir = (largura: number) => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(largura)
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private avisar: () => void) {}
        observe = () => this.avisar()
        disconnect = () => {}
      },
    )
  }
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each([
    { tela: <FormularioCustos />, slug: "custos", adicionar: "Adicionar custo fixo", nome: "Outros custos fixos", limite: 420 },
    { tela: <FormularioCustos />, slug: "custos", adicionar: "Adicionar comissão", nome: "Comissões", limite: 560 },
    { tela: <FormularioFaturamento />, slug: "faturamento", adicionar: "Adicionar produto", nome: "Produtos", limite: 720 },
  ])("$nome vira bloco com $limite px ou menos", async ({ tela, slug, adicionar, nome, limite }) => {
    const user = userEvent.setup()
    medir(limite + 1)
    const { unmount } = emTela(tela, slug)
    await user.click(screen.getByRole("button", { name: adicionar }))
    expect(screen.getByRole("grid", { name: nome })).toBeInTheDocument()
    unmount()

    medir(limite)
    emTela(tela, slug)
    const blocos = screen.getByRole("table", { name: nome })
    expect(within(blocos).queryByRole("gridcell")).not.toBeInTheDocument()
    expect(within(blocos).getAllByRole("cell").length).toBeGreaterThan(0)
  })

  it("no bloco, o Tab segue os campos até Remover, e as setas ficam no campo", async () => {
    const user = userEvent.setup()
    medir(300)
    emTela(<FormularioCustos />, "custos")
    await user.click(screen.getByRole("button", { name: "Adicionar comissão" }))

    const blocos = screen.getByRole("table", { name: "Comissões" })
    expect(within(blocos).getByText("Comissão 1")).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Descrição, Comissão 1" })).toHaveFocus()
    await user.keyboard("{ArrowDown}")
    expect(screen.getByRole("textbox", { name: "Descrição, Comissão 1" })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("textbox", { name: "Parte do faturamento, Comissão 1" })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("textbox", { name: "Percentual sobre essa parte, Comissão 1" })).toHaveFocus()
    await user.tab()
    const remover = screen.getByRole("button", { name: "Remover Comissão 1" })
    expect(remover).toHaveFocus()
    expect(remover).toHaveTextContent("Remover")
  })
})
