import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ProvedorLeitura } from "@/components/shared/contexto-rascunho"
import { ComQuery } from "@/features/__tests__/com-query"
import { FormularioCapa } from "@/features/estrategico/components/FormularioCapa"
import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"
import { FormularioMarketing } from "@/features/estrategico/components/FormularioMarketing"
import { FormularioOperacional } from "@/features/estrategico/components/FormularioOperacional"
import { FormularioSumario } from "@/features/estrategico/components/FormularioSumario"
import { FormularioCustos } from "@/features/financeiro/components/FormularioCustos"
import { FormularioFaturamento } from "@/features/financeiro/components/FormularioFaturamento"
import { FormularioFinanciamento } from "@/features/financeiro/components/FormularioFinanciamento"
import { FormularioInvestimentos } from "@/features/financeiro/components/FormularioInvestimentos"
import { FormularioMaoDeObra } from "@/features/financeiro/components/FormularioMaoDeObra"
import { FormularioSazonalidade } from "@/features/financeiro/components/FormularioSazonalidade"
import { FormularioTributos } from "@/features/financeiro/components/FormularioTributos"
import { TelaDreIndicadores } from "@/features/financeiro/components/TelaDreIndicadores"
import { FormularioMercado } from "@/features/mercado/components/FormularioMercado"
import { dicaDaTela, SECOES_DA_TELA } from "@/features/plano/dicas"
import { PARTES_DA_TELA } from "@/features/plano/progresso"
import { planoPadrao } from "@/features/plano/schema"
import { comToken } from "@/lib/__tests__/com-token"
import { usePlanStore } from "@/stores/usePlanStore"
import type { BusinessPlan } from "@/types/business-plan"

const caminho = vi.hoisted(() => ({ atual: "" }))
vi.mock("next/navigation", () => ({ usePathname: () => caminho.atual, useRouter: () => ({ push: vi.fn() }) }))

const TELAS: Record<string, () => ReactNode> = {
  capa: FormularioCapa,
  sumario: FormularioSumario,
  mercado: FormularioMercado,
  fofa: FormularioFofa,
  marketing: FormularioMarketing,
  operacional: FormularioOperacional,
  "financeiro/investimentos": FormularioInvestimentos,
  "financeiro/faturamento": FormularioFaturamento,
  "financeiro/mao-de-obra": FormularioMaoDeObra,
  "financeiro/custos": FormularioCustos,
  "financeiro/tributos": FormularioTributos,
  "financeiro/financiamento": FormularioFinanciamento,
  "financeiro/sazonalidade": FormularioSazonalidade,
}
const SLUGS = Object.keys(TELAS)

const novo = () => ({ ...planoPadrao("Teste"), id: "p1" })

/** Uma resposta em cada seção de cada tela. */
const completo = (): BusinessPlan => {
  const p = novo()
  const { financeiro: f, marketing, mercado } = p
  p.capa.empresa = "Horta Viva"
  p.sumario.setor = "Agricultura urbana"
  mercado.necessidades.necessidadesClientes = "Regar na hora certa"
  mercado.segmentacao.geografica = "Fortaleza"
  mercado.consumidores.pf.idade = "Adultos"
  mercado.consumidores.pj.tamanhoEmpresa = "Pequenas"
  mercado.fornecedores = [{ produtoInsumo: "Sensor", fornecedores: "", periodicidadeCompra: "", volumesMinimos: "", condicoesPagamentoEntrega: "", outras: "" }]
  mercado.concorrentes = [{ nome: "Rega Fácil", tipo: "DIRETO", produtosServicos: "", pontosFortes: "", pontosFracos: "" }]
  p.fofa = { forcas: ["Equipe"], fraquezas: ["Caixa"], oportunidades: ["Edital"], ameacas: ["Câmbio"] }
  marketing.produto.qualidade.posicao = "IGUAL"
  marketing.preco.justificativa = "Custo e valor"
  marketing.promocao.eventos = "Feira"
  marketing.comunicacao.publico = "Hortas"
  marketing.distribuicao.canais = ["INTERNET"]
  marketing.forcaVendas.perfil = "Sócios"
  p.operacional.funcoes = "Montagem"
  p.operacional.layout.fluxos = "Bancada única"
  const item = [{ descricao: "Item", valor: 10 }]
  for (const grupo of ["construcoes", "maquinas", "moveis", "computadores", "taxaFranquia", "veiculos"] as const) f.investimentoFixo[grupo].itens = item
  f.investimentoFixo.outros.itens = [{ ...item[0], taxaDepreciacao: 0 }]
  f.prazosEstoques.diasEstoque = 10
  f.faturamento = { produtos: [{ descricao: "Kit", quantidade: 1, custoUnitario: 1, preco: 2 }], servicos: [{ descricao: "Visita", quantidade: 1, custoUnitario: 1, preco: 2 }] }
  f.maoDeObra.funcionarios = [{ cargo: "Técnico", quantidade: 1, salario: 1 }]
  f.maoDeObra.proLabore = 100
  f.custosFixos.agua = 10
  f.custosFixos.outros = item
  const parte = [{ descricao: "Parte", percentualFaturamento: 0.1, percentualComissao: 0.1 }]
  f.outrosCustosVariaveis = { comissoes: parte, cartoes: parte, inadimplencia: 0.02, outros: item }
  f.regimeTributario = { tipo: "MEI", ocupacao: "", atividades: [{ atividade: "Comércio", receitaMensal: 1 }] }
  for (const chave of ["principal", "fin2", "fin3", "outros"] as const) f.financiamentos[chave].valor = 100
  f.dataInicio = "2030-01-01"
  f.sazonalidade.anos[0].variacaoCustoFixo = 0.1
  return p
}

let ia = false
beforeEach(() => {
  ia = false
  vi.stubGlobal("fetch", vi.fn(comToken(async () => new Response(JSON.stringify({ disponivel: ia, consentido: false })))))
  usePlanStore.setState(usePlanStore.getInitialState())
})
afterEach(() => vi.unstubAllGlobals())

const abrir = (slug: string, plano: BusinessPlan, leitura = false) => {
  usePlanStore.getState().hidratar(plano)
  caminho.atual = `/planos/p1/${slug}/`
  const Tela = TELAS[slug] ?? TelaDreIndicadores
  render(<ProvedorLeitura value={leitura}><Tela /></ProvedorLeitura>, { wrapper: ComQuery })
}
const dicas = () => screen.queryAllByText("Ivo Criativo")
const cartao = (nome: string) => within(screen.getByRole("region", { name: nome }))

/** O caminho de cada campo dentro de um valor. Uma lista conta como um campo. */
const folhas = (valor: unknown): string[][] =>
  valor && typeof valor === "object" && !Array.isArray(valor)
    ? Object.entries(valor).flatMap(([chave, filho]) => folhas(filho).map((resto) => [chave, ...resto]))
    : [[]]

const mudar = (alvo: Record<string, unknown>, [chave, ...resto]: string[]): void => {
  if (resto.length > 0) return mudar(alvo[chave] as Record<string, unknown>, resto)
  alvo[chave] = Array.isArray(alvo[chave]) ? ["outro"] : "outro"
}

describe("SECOES_DA_TELA", () => {
  it("tem as mesmas telas do progresso", () => {
    expect(Object.keys(SECOES_DA_TELA).sort()).toEqual(Object.keys(PARTES_DA_TELA).sort())
    expect([...SLUGS].sort()).toEqual(Object.keys(PARTES_DA_TELA).sort())
  })

  it.each(Object.keys(PARTES_DA_TELA))("%s: cada campo que a tela edita responde a uma única seção", (slug) => {
    const padrao = novo()
    const lidas = (p: BusinessPlan) => SECOES_DA_TELA[slug].map(({ partes }) => JSON.stringify(partes(p)))
    PARTES_DA_TELA[slug](padrao).forEach((parte, i) => {
      const caminhos = folhas(parte).filter((campo) => campo.length > 0)
      expect(caminhos.length).toBeGreaterThan(0)
      for (const campo of caminhos) {
        const alterado = structuredClone(padrao)
        mudar(PARTES_DA_TELA[slug](alterado)[i] as Record<string, unknown>, campo)
        const mudaram = lidas(alterado).filter((texto, n) => texto !== lidas(padrao)[n])
        expect(mudaram, campo.join(".")).toHaveLength(1)
      }
    })
  })

  it("a data de início que veio com o plano não conta como resposta, nem dias depois", () => {
    const plano = { ...novo(), criadoEm: "2026-01-10T15:00:00.000Z" }
    plano.financeiro.dataInicio = "2026-01-10"
    expect(dicaDaTela("financeiro/sazonalidade", plano)).toBe(SECOES_DA_TELA["financeiro/sazonalidade"][0])
    plano.financeiro.dataInicio = "2026-02-01"
    expect(dicaDaTela("financeiro/sazonalidade", plano)).toBe(SECOES_DA_TELA["financeiro/sazonalidade"][1])
  })
})

describe("dica do Ivo nas telas do plano", () => {
  it.each(SLUGS)("%s: plano novo tem uma dica, no fim da primeira seção", (slug) => {
    abrir(slug, novo())
    expect(dicas()).toHaveLength(1)
    const [primeira] = SECOES_DA_TELA[slug]
    const secao = within(screen.getAllByRole("region")[0])
    expect(secao.getByText(new RegExp(`${primeira.orientacao.finalidade.slice(0, 30)}.*O ícone \\(i\\) traz um exemplo\\.$`))).toBeInTheDocument()
  })

  it.each(SLUGS)("%s: plano completo não tem dica", (slug) => {
    abrir(slug, completo())
    expect(dicas()).toHaveLength(0)
  })

  it("muda de seção ao sair do campo, e o foco segue para o campo seguinte", async () => {
    const user = userEvent.setup()
    abrir("operacional", novo())
    const campos = screen.getAllByRole("textbox")
    await user.type(campos[0], "Até 200 sensores")
    expect(cartao("Processo operacional").getByText("Ivo Criativo")).toBeInTheDocument()
    await user.tab()
    expect(campos[1]).toHaveFocus()
    await waitFor(() => expect(cartao("Layout").getByText("Ivo Criativo")).toBeInTheDocument())
    expect(dicas()).toHaveLength(1)
  })

  it("com o botão do mouse pressionado, fica onde está: o clique em outra seção não se perde", async () => {
    const user = userEvent.setup()
    abrir("operacional", novo())
    const campos = screen.getAllByRole("textbox")
    await user.type(campos[0], "Até 200 sensores")
    await user.pointer({ keys: "[MouseLeft>]", target: cartao("Layout").getAllByRole("textbox")[0] })
    await new Promise((r) => setTimeout(r, 30))
    expect(cartao("Processo operacional").getByText("Ivo Criativo")).toBeInTheDocument()
    await user.pointer({ keys: "[/MouseLeft]" })
    await waitFor(() => expect(cartao("Layout").getByText("Ivo Criativo")).toBeInTheDocument())
  })

  it("ao mudar de seção, a página rola junto e o campo em foco não sai do lugar", async () => {
    const rolar = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined)
    const user = userEvent.setup()
    abrir("operacional", novo())
    const campos = screen.getAllByRole("textbox")
    vi.spyOn(campos[1], "getBoundingClientRect").mockImplementation(() => ({ top: cartao("Layout").queryByText("Ivo Criativo") ? 380 : 500 }) as DOMRect)
    await user.type(campos[0], "Até 200 sensores")
    await user.tab()
    await waitFor(() => expect(rolar).toHaveBeenCalledExactlyOnceWith({ top: -120, behavior: "instant" }))
    rolar.mockRestore()
  })

  it("não é anunciada pelo leitor de tela, nem quando a consulta da IA muda o final", async () => {
    ia = true
    abrir("mercado", novo())
    expect(await screen.findByText(/peça uma sugestão da IA/)).not.toHaveAttribute("aria-live")
  })

  it("com a IA, a dica indica a sugestão só nas seções que a têm", async () => {
    ia = true
    abrir("mercado", novo())
    expect(await screen.findByText(/Se preferir, peça uma sugestão da IA e revise antes de aplicar\.$/)).toBeInTheDocument()
  })

  it("com a IA, a seção sem sugestão continua indicando o exemplo", async () => {
    ia = true
    abrir("mercado", { ...completo(), mercado: { ...completo().mercado, fornecedores: [] } })
    await screen.findAllByRole("button", { name: /Sugerir com IA/ })
    expect(cartao("Fornecedores").getByText(/O ícone \(i\) traz um exemplo\.$/)).toBeInTheDocument()
  })

  it("não aparece na pausa", () => {
    abrir("operacional", novo(), true)
    expect(dicas()).toHaveLength(0)
  })

  it("não aparece em DRE e indicadores", () => {
    abrir("financeiro/dre-indicadores", novo())
    expect(dicas()).toHaveLength(0)
  })
})
