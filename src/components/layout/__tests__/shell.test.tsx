import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render as renderSemProvedor, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { use } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { BotaoSair } from "@/components/layout/BotaoSair"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { WizardNavigation } from "@/components/layout/WizardNavigation"
import type { ServicoDaLista } from "@/features/lista/tipos"
import { descartarRascunhos, guardarRascunho, haRascunho } from "@/features/mentor/rascunhos"
import { listasPorSalvar, mudarItens, receberLista } from "@/stores/useListasStore"
import { planoPadrao } from "@/features/plano/schema"
import { analisarCaminho, ETAPAS, proximaTela, telaAnterior, telaPorSlug } from "@/lib/etapas"
import { comToken, responderToken } from "@/lib/__tests__/com-token"
import { usePlanStore } from "@/stores/usePlanStore"

const push = vi.hoisted(() => vi.fn())
const caminho = vi.hoisted(() => ({ atual: "/planos/p1/financeiro/dre-indicadores" }))
vi.mock("next/navigation", () => ({
  usePathname: () => caminho.atual,
  useRouter: () => ({ push }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const client = new QueryClient()
const render = (tela: React.ReactElement) =>
  renderSemProvedor(tela, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })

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
    expect(within(menu).getByRole("link", { name: "6. Relatório" })).toHaveAttribute("href", "/planos/p1/relatorio")
  })

  it("mostra o progresso só das etapas com algo a preencher", () => {
    renderizar()
    const barras = within(screen.getByRole("navigation", { name: "Etapas do plano" })).getAllByRole("progressbar")
    expect(barras.map((b) => b.getAttribute("aria-label"))).toEqual(
      ["Identificação", "Mercado", "Marketing", "Operacional", "Financeiro"].map((nome) => `Progresso da etapa ${nome}`),
    )
  })

  it("marca em vermelho só a etapa atual", () => {
    renderizar()
    const itens = within(screen.getByRole("navigation", { name: "Etapas do plano" })).getAllByRole("link")
    const marcados = itens.filter((item) => item.querySelector(".bg-vermelho-logo[aria-hidden]"))
    expect(marcados).toEqual(itens.filter((item) => item.getAttribute("aria-current") === "step"))
    expect(marcados).toHaveLength(1)
  })

  it("mostra a marca e o nome no topo", () => {
    renderizar()
    const logo = screen.getByAltText("CriarCE")
    expect(screen.getByText("Jornada Hard")).toHaveClass("sr-only", "sm:not-sr-only")
    expect(logo.compareDocumentPosition(screen.getByRole("navigation", { name: "Trilha" }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("mostra o rodapé institucional", () => {
    renderizar()
    expect(screen.getByText("IMPULSIONA")).toHaveClass("text-verde-texto")
    expect(screen.getByText(/SEU PLANO QUE/)).toBeInTheDocument()
    expect(screen.getByText("Governo do Ceará · Secitece")).toBeInTheDocument()
  })

  it("oferece o botão de sair", () => {
    renderizar()
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument()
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
    // Em tela estreita, o rótulo quebra dentro do botão em vez de alargar a página.
    for (const acao of [screen.getByRole("link", { name: "Voltar" }), screen.getByRole("button", { name: "Salvar e continuar" })])
      expect(acao).toHaveClass("max-lg:whitespace-normal", "min-w-0")
  })
})

describe("shell na lista de planos", () => {
  beforeEach(() => {
    caminho.atual = "/planos"
  })
  afterEach(() => {
    caminho.atual = "/planos/p1/financeiro/dre-indicadores"
  })

  it("mostra a barra da jornada e o conteúdo, sem etapas, progresso nem botão Salvar", () => {
    const { container } = renderizar()
    expect(screen.getByRole("main")).toHaveTextContent("conteudo")
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeInTheDocument()
    // Escondido até a rolagem, o botão fica fora da árvore de acessibilidade: busca pelo rótulo.
    expect(screen.getByLabelText("Voltar ao topo")).toBeInTheDocument()
    expect(container.querySelector("aside")).toBeNull()
    expect(screen.queryByRole("button", { name: "Abrir menu" })).not.toBeInTheDocument()
    expect(screen.queryByRole("navigation", { name: "Etapas do plano" })).not.toBeInTheDocument()
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Salvar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Voltar" })).not.toBeInTheDocument()
  })
})

describe("carregamento da rota", () => {
  it("avisa enquanto os arquivos da tela chegam", () => {
    const nunca = new Promise<never>(() => {})
    const Suspensa = () => use(nunca)
    render(
      <DashboardLayout>
        <Suspensa />
      </DashboardLayout>,
    )
    expect(screen.getByRole("status")).toHaveTextContent("Carregando")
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
    render(<WizardNavigation slug="financeiro/dre-indicadores" planId="p1" />)
    await userEvent.click(screen.getByRole("button", { name: "Salvar e continuar" }))
    expect(push).toHaveBeenCalledExactlyOnceWith("/planos/p1/relatorio")
  })
})

describe("Sair", () => {
  const assign = vi.fn()
  const fetchMock = vi.fn()
  const ok = { ok: true, status: 204, json: async () => ({}) }
  const falha = { ok: false, status: 500, json: async () => ({}) }
  const chamadas = () => fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`)
  const sair = () => userEvent.click(screen.getByRole("button", { name: "Sair" }))

  beforeEach(() => {
    vi.stubGlobal("fetch", comToken(fetchMock))
    responderToken(200)
    vi.stubGlobal("location", { assign })
    fetchMock.mockReset().mockResolvedValue(ok)
    assign.mockReset()
    usePlanStore.setState(usePlanStore.getInitialState())
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    usePlanStore.setState(usePlanStore.getInitialState())
  })

  const editarCapa = () => {
    const { hidratar, atualizarSecao } = usePlanStore.getState()
    const plano = planoPadrao("Teste")
    hidratar(plano)
    atualizarSecao("capa", { ...plano.capa, empresa: "Pendente" })
    return plano
  }

  it("faz POST /auth/logout e vai para /entrar com navegação de página inteira", async () => {
    render(<BotaoSair />)
    await sair()
    expect(chamadas()).toEqual(["POST /auth/logout"])
    expect(assign).toHaveBeenCalledExactlyOnceWith("/entrar")
  })

  it.each([
    ["resposta de erro", () => fetchMock.mockResolvedValue(falha)],
    ["rede fora", () => fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))],
  ])("com %s avisa e permanece na tela", async (_caso, preparar) => {
    preparar()
    render(<BotaoSair />)
    await sair()
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível sair. Tente novamente.")
    expect(assign).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Sair" })).toBeEnabled()
  })

  it("grava as edições pendentes antes de encerrar a sessão", async () => {
    const plano = editarCapa()
    // O plano aberto está no cache.
    client.setQueryData(["plan", plano.id], plano)
    render(<BotaoSair />)
    await sair()
    expect(chamadas()).toEqual([`PATCH /api/plans/${plano.id}/sections/capa`, "POST /auth/logout"])
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).empresa).toBe("Pendente")
    expect(usePlanStore.getState().dirty.size).toBe(0)
    expect(assign).toHaveBeenCalledWith("/entrar")
    expect(client.getQueryData(["plan", plano.id])).toEqual({})
  })

  it("se não der para gravar, avisa, mantém a sessão e a edição", async () => {
    const plano = editarCapa()
    fetchMock.mockResolvedValue(falha)
    render(<BotaoSair />)
    await sair()
    expect(chamadas()).toEqual([`PATCH /api/plans/${plano.id}/sections/capa`])
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível salvar suas alterações em Pendente. Você continua conectado.")
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)
    expect(assign).not.toHaveBeenCalled()
  })

  it("com a sessão expirada, orienta a entrar em outra aba e mantém a edição", async () => {
    editarCapa()
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) })
    render(<BotaoSair />)
    await sair()
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Sua sessão expirou. Entre de novo em outra aba e tente sair outra vez para salvar suas alterações.",
    )
    const outraAba = screen.getByRole("link", { name: "Entrar em outra aba" })
    expect(outraAba).toHaveAttribute("href", "/entrar")
    expect(outraAba).toHaveAttribute("target", "_blank")
    expect(outraAba).toHaveAttribute("rel", "noopener")
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)
    expect(assign).not.toHaveBeenCalled()
  })

  it("com valor inválido na tela, que nunca foi gravado, não encerra a sessão", async () => {
    usePlanStore.getState().marcarRascunhoInvalido(true)
    render(<BotaoSair />)
    await sair()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByRole("alert")).toHaveTextContent("Corrija os campos destacados antes de sair.")
  })

  const sairSemSalvar = () => userEvent.click(screen.getByRole("button", { name: "Sair sem salvar" }))

  it("Sair sem salvar só aparece quando o salvamento falha; encerra a sessão e descarta as pendências antes de navegar", async () => {
    editarCapa()
    fetchMock.mockResolvedValueOnce(falha)
    let pendentesAoNavegar = -1
    assign.mockImplementation(() => (pendentesAoNavegar = usePlanStore.getState().dirty.size))
    render(<BotaoSair />)
    expect(screen.queryByRole("button", { name: "Sair sem salvar" })).not.toBeInTheDocument()
    await sair()
    fetchMock.mockClear()
    await sairSemSalvar()
    expect(chamadas()).toEqual(["POST /auth/logout"])
    expect(assign).toHaveBeenCalledExactlyOnceWith("/entrar")
    // Com pendências, o beforeunload pediria uma segunda confirmação.
    expect(pendentesAoNavegar).toBe(0)
  })

  it("Sair sem salvar descarta também o texto por salvar de um plano deixado antes", async () => {
    editarCapa()
    usePlanStore.getState().hidratar({ ...planoPadrao("Outro"), id: "outro" })
    fetchMock.mockResolvedValueOnce(falha)
    let guardadosAoNavegar = {}
    assign.mockImplementation(() => (guardadosAoNavegar = usePlanStore.getState().guardados))
    render(<BotaoSair />)
    await sair()
    expect(Object.keys(usePlanStore.getState().guardados)).toHaveLength(1)
    // O plano aberto não tem pendência: a mensagem nomeia o que ficou para trás.
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível salvar suas alterações em Pendente. Você continua conectado.")
    guardadosAoNavegar = { naoNavegou: true }
    await sairSemSalvar()
    expect(guardadosAoNavegar).toEqual({})
  })

  it("Sair sem salvar também vale para valor inválido na tela", async () => {
    usePlanStore.getState().marcarRascunhoInvalido(true)
    let invalidoAoNavegar = true
    assign.mockImplementation(() => (invalidoAoNavegar = usePlanStore.getState().rascunhoInvalido))
    render(<BotaoSair />)
    await sair()
    await sairSemSalvar()
    expect(chamadas()).toEqual(["POST /auth/logout"])
    expect(assign).toHaveBeenCalledExactlyOnceWith("/entrar")
    // O beforeunload também pede confirmação com valor inválido na tela.
    expect(invalidoAoNavegar).toBe(false)
  })

  it("se o logout de Sair sem salvar falhar, avisa e mantém a edição", async () => {
    editarCapa()
    fetchMock.mockResolvedValue(falha)
    render(<BotaoSair />)
    await sair()
    await sairSemSalvar()
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível sair. Tente novamente.")
    expect(usePlanStore.getState().dirty.has("capa")).toBe(true)
    expect(assign).not.toHaveBeenCalled()
  })

  it("com um parecer por enviar, Sair pergunta antes de encerrar, e Sair sem enviar o descarta", async () => {
    guardarRascunho("mare/plano", { resultado: "ajustes", orientacao: "Rever o preço", prazo: "" })
    let porEnviarAoNavegar = true
    assign.mockImplementation(() => (porEnviarAoNavegar = haRascunho()))
    render(<BotaoSair />)
    await sair()
    expect(chamadas()).toEqual([])
    expect(screen.getByRole("alert")).toHaveTextContent("Há um parecer que ainda não foi enviado. Ao sair, o texto é descartado.")
    await userEvent.click(screen.getByRole("button", { name: "Sair sem enviar" }))
    expect(chamadas()).toEqual(["POST /auth/logout"])
    expect(assign).toHaveBeenCalledExactlyOnceWith("/entrar")
    expect(porEnviarAoNavegar).toBe(false)
  })

  it("com a lista de compras por salvar, Sair grava antes; se falhar, pergunta, e Sair sem salvar a descarta", async () => {
    const salva = { startup: "Maré Clara", versao: 1, itens: [], enviadaEm: null }
    const gravar = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")))
    receberLista("mare", { gravar } as unknown as ServicoDaLista, salva)
    mudarItens("mare", () => [{ id: "a".repeat(32), item: "Sensor", quantidade: "1", especificacoes: "", referencia: "", retiradas: [] }])
    render(<BotaoSair />)
    await sair()
    expect(gravar).toHaveBeenCalledOnce()
    expect(chamadas()).toEqual([])
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível salvar suas alterações em Lista de Compras de Maré Clara. Você continua conectado.")
    await sairSemSalvar()
    expect(chamadas()).toEqual(["POST /auth/logout"])
    expect(listasPorSalvar()).toEqual([])
  })

  it("se o logout de Sair sem enviar falhar, avisa e mantém o parecer", async () => {
    guardarRascunho("mare/plano", { resultado: "ajustes", orientacao: "Rever o preço", prazo: "" })
    fetchMock.mockResolvedValue(falha)
    render(<BotaoSair />)
    await sair()
    await userEvent.click(screen.getByRole("button", { name: "Sair sem enviar" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível sair. Tente novamente.")
    expect(haRascunho()).toBe(true)
    descartarRascunhos()
  })

  it("na demonstração continua um link para a entrada", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    vi.resetModules()
    const { BotaoSair: Demo } = await import("@/components/layout/BotaoSair")
    render(<Demo />)
    expect(screen.getByRole("link", { name: "Sair" })).toHaveAttribute("href", "/entrar")
    vi.unstubAllEnvs()
  })
})

describe("etapas", () => {
  it("lê o plano e a tela com ou sem barra no fim", () => {
    for (const fim of ["", "/"]) expect(analisarCaminho(`/planos/p1/financeiro/custos${fim}`)).toEqual({ planId: "p1", slug: "financeiro/custos" })
    for (const semPlano of ["/planos/", "/jornada/trilha"]) expect(analisarCaminho(semPlano)).toEqual({ planId: "", slug: "" })
  })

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
    ["conflito", "Não salvo, escolha o texto"],
  ] as const)("estado %s mostra %s", (estado, texto) => {
    render(<SaveStatus estado={estado} />)
    expect(screen.getByText(texto)).toBeInTheDocument()
  })

  it("estado salvo mostra o tempo decorrido", () => {
    render(<SaveStatus estado="salvo" salvoEm={new Date(Date.now() - 2000)} />)
    expect(screen.getByText("Salvo há 2s")).toBeInTheDocument()
  })
})
