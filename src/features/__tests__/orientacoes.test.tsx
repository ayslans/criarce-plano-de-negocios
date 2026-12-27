import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { ComQuery } from "@/features/__tests__/com-query"
import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import { TelaPreenchimento } from "@/features/documentos/components/TelaPreenchimento"
import { SECOES } from "@/features/documentos/secoes"
import { FormularioCapa } from "@/features/estrategico/components/FormularioCapa"
import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"
import { FormularioMarketing } from "@/features/estrategico/components/FormularioMarketing"
import { FormularioOperacional } from "@/features/estrategico/components/FormularioOperacional"
import { FormularioSumario } from "@/features/estrategico/components/FormularioSumario"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { FormularioCustos } from "@/features/financeiro/components/FormularioCustos"
import { FormularioFaturamento } from "@/features/financeiro/components/FormularioFaturamento"
import { FormularioFinanciamento } from "@/features/financeiro/components/FormularioFinanciamento"
import { FormularioInvestimentos } from "@/features/financeiro/components/FormularioInvestimentos"
import { FormularioMaoDeObra } from "@/features/financeiro/components/FormularioMaoDeObra"
import { FormularioSazonalidade } from "@/features/financeiro/components/FormularioSazonalidade"
import { FormularioTributos } from "@/features/financeiro/components/FormularioTributos"
import { TelaDreIndicadores } from "@/features/financeiro/components/TelaDreIndicadores"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { FormularioMercado } from "@/features/mercado/components/FormularioMercado"
import { ORIENTACOES_MERCADO } from "@/features/mercado/orientacoes"
import { planoPadrao } from "@/features/plano/schema"
import { usePlanStore } from "@/stores/usePlanStore"
import { verificarOrientacoes } from "./verificar-orientacoes"

const caminho = vi.hoisted(() => ({ atual: "/planos/p1/capa" }))
vi.mock("next/navigation", () => ({
  usePathname: () => caminho.atual,
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const emTela = (tela: ReactNode, rota: string) => {
  caminho.atual = rota
  return render(<DashboardLayout>{tela}</DashboardLayout>, { wrapper: ComQuery })
}

beforeEach(() => {
  usePlanStore.setState(usePlanStore.getInitialState())
  usePlanStore.getState().hidratar({ ...planoPadrao("Teste"), id: "p1" })
})

const telas: [string, () => ReactNode, string][] = [
  ["Capa", FormularioCapa, "capa"],
  ["Sumário", FormularioSumario, "sumario"],
  ["FOFA", FormularioFofa, "fofa"],
  ["Marketing", FormularioMarketing, "marketing"],
  ["Operacional", FormularioOperacional, "operacional"],
  ["Mercado", FormularioMercado, "mercado"],
]

const CONDICIONAIS = [
  "Ocupação do MEI",
  "Alíquota de ISS",
  "Vendas com ICMS para Sul e Sudeste",
  "Vendas com ICMS para Norte e Nordeste",
  "Compras com ICMS de Sul e Sudeste",
  "Compras com ICMS de Norte e Nordeste",
]

const financeiras: [string, () => ReactNode, string, readonly string[]][] = [
  ["Investimentos", FormularioInvestimentos, "investimentos", []],
  ["Faturamento", FormularioFaturamento, "faturamento", []],
  ["Mão de obra", FormularioMaoDeObra, "mao-de-obra", []],
  ["Custos", FormularioCustos, "custos", []],
  ["Tributos", FormularioTributos, "tributos", CONDICIONAIS],
  ["Financiamento", FormularioFinanciamento, "financiamento", []],
  ["Sazonalidade", FormularioSazonalidade, "sazonalidade", []],
  ["DRE e indicadores", TelaDreIndicadores, "dre-indicadores", []],
]

describe("orientações das telas", () => {
  it.each(telas)("%s: cada campo tem orientação e cada orientação existe na tela", async (_nome, Tela, rota) => {
    emTela(<Tela />, `/planos/p1/${rota}`)
    for (const botao of screen.queryAllByRole("button", { name: /^Adicionar/ })) await userEvent.click(botao)
    await verificarOrientacoes()
    expect(screen.queryByText(/consultor/i)).not.toBeInTheDocument()
  }, 60000)

  it.each(["requisitos", "levantamento"] as const)("%s: as seis seções têm finalidade, como preencher e exemplo", async (tipo) => {
    render(<TelaPreenchimento tipo={tipo} situacao="em-preenchimento" prazo={null} valores={{}} mudar={vi.fn()} salvamento={null} />, { wrapper: ComQuery })
    expect(screen.getAllByRole("region")).toHaveLength(6)
    await verificarOrientacoes()
    for (const { orientacao } of SECOES[tipo]) {
      expect(orientacao.itens).toHaveLength(1)
      expect(orientacao.itens[0].exemplo).toBeTruthy()
    }
  }, 60000)

  it.each(financeiras)("%s: cada campo tem orientação e cada orientação existe na tela", async (_nome, Tela, rota, condicionais) => {
    const plano = usePlanStore.getState().plano!
    const { principal } = plano.financeiro.financiamentos
    usePlanStore.getState().atualizarSecao("financeiro", {
      ...plano.financeiro,
      financiamentos: { ...plano.financeiro.financiamentos, principal: { ...principal, valor: 50000, prazo: 36 } },
    })
    emTela(<Tela />, `/planos/p1/${rota}`)
    for (const botao of screen.queryAllByRole("button", { name: /^Adicionar/ })) await userEvent.click(botao)
    if (rota === "financiamento") expect(screen.getByRole("region", { name: "Tabela de amortização" })).toBeInTheDocument()
    await verificarOrientacoes(condicionais)
    expect(screen.queryByText(/consultor/i)).not.toBeInTheDocument()
  }, 120000)

  it.each(["MEI", "SIMPLES", "PRESUMIDO", "REAL"])("Tributos no regime %s: campos condicionais têm orientação", async (regime) => {
    emTela(<FormularioTributos />, "/planos/p1/tributos")
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Regime tributário" }), regime)
    const lucro = regime === "PRESUMIDO" || regime === "REAL"
    expect(screen.queryByLabelText("Ocupação do MEI") !== null).toBe(regime === "MEI")
    for (const campo of CONDICIONAIS.slice(1)) expect(screen.queryByLabelText(campo) !== null, campo).toBe(lucro)
    await verificarOrientacoes(CONDICIONAIS)
  }, 120000)

  it("abrir o (i) preserva o que foi digitado", async () => {
    emTela(<FormularioCapa />, "/planos/p1/capa")
    await userEvent.type(screen.getByRole("textbox", { name: "Nome da empresa" }), "AgroSensor")
    await userEvent.click(screen.getByRole("button", { name: "Como preencher: Identificação do plano" }))
    await screen.findByRole("dialog", { name: "Identificação do plano" })
    await userEvent.keyboard("{Escape}")
    expect(screen.getByRole("textbox", { name: "Nome da empresa" })).toHaveValue("AgroSensor")
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("AgroSensor")
  })

  it("os textos seguem o padrão", () => {
    expect(Object.keys(ORIENTACOES_ESTRATEGICO)).toHaveLength(14)
    expect(Object.keys(ORIENTACOES_MERCADO)).toHaveLength(6)
    expect(Object.keys(ORIENTACOES_FINANCEIRO)).toHaveLength(38)
    const todas: Orientacao[] = [
      ...Object.values(ORIENTACOES_ESTRATEGICO),
      ...Object.values(ORIENTACOES_MERCADO),
      ...Object.values(ORIENTACOES_FINANCEIRO),
      ...[...SECOES.requisitos, ...SECOES.levantamento].map(({ orientacao }) => orientacao),
    ]
    const textos = todas.flatMap((o) => [o.finalidade, ...o.itens.flatMap((i) => [i.campo, i.como, i.exemplo ?? ""])])
    for (const t of textos) expect(t).not.toMatch(/[—–]/)
    for (const o of todas) {
      expect(o.finalidade.trim()).not.toBe("")
      for (const i of o.itens) {
        expect(i.campo.trim()).not.toBe("")
        expect(i.como.trim()).not.toBe("")
        if (i.exemplo !== undefined) expect(i.exemplo.trim()).not.toBe("")
      }
    }
    const finalidades = todas.map((o) => o.finalidade)
    expect(new Set(finalidades).size).toBe(finalidades.length)
  })
})
