import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ComQuery } from "@/features/__tests__/com-query"
import { TelaBoasVindas } from "@/features/jornada/components/TelaBoasVindas"
import { TelaMapa } from "@/features/jornada/components/TelaMapa"
import { TelaTrilha } from "@/features/jornada/components/TelaTrilha"
import type { Perfil } from "@/features/jornada/tipos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"
import { JornadaDoPrototipo } from "@/features/prototipo/components/JornadaDoPrototipo"
import { DocumentosDoPrototipo } from "@/features/prototipo/components/DocumentosDoPrototipo"
import { hojeMais } from "@/features/prototipo/dados-iniciais"
import { entrarComo, enviar, escolherTrilha, recomecar, registrarParecer, responder, salvarPerfil, usePrototipo } from "@/features/prototipo/store"
import { formatarDataExtenso } from "@/lib/formatters"

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  recomecar()
})

const abrir = (tela: ReactNode) =>
  render(
    <ComQuery>
      <GuardaPrototipo papel="startup">
        <JornadaDoPrototipo>{tela}</JornadaDoPrototipo>
      </GuardaPrototipo>
    </ComQuery>,
  )

const perfil: Perfil = { nome: "Marina Lopes", startup: "Horta Viva", papel: "Fundadora", cidade: "Sobral", telefone: "", maiorDeIdade: true }
const marina = () => usePrototipo.getState().startups.marina
const fala = () => screen.getByText("Ivo Criativo").nextElementSibling

describe("fluxo da jornada", () => {
  it("sem perfil, o mapa e a trilha levam às boas-vindas", () => {
    entrarComo("marina")
    abrir(<TelaMapa />).unmount()
    expect(replace).toHaveBeenLastCalledWith("/jornada/boas-vindas")
    replace.mockClear()
    abrir(<TelaTrilha />)
    expect(replace).toHaveBeenLastCalledWith("/jornada/boas-vindas")
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  })

  it("sem trilha, o mapa leva à trilha", () => {
    entrarComo("marina")
    salvarPerfil("marina", perfil)
    abrir(<TelaMapa />)
    expect(replace).toHaveBeenLastCalledWith("/jornada/trilha")
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  })
})

describe("boas-vindas", () => {
  it("abre vazia, mostra os erros junto dos campos e não grava", async () => {
    entrarComo("marina")
    abrir(<TelaBoasVindas />)
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue("")
    await userEvent.type(screen.getByRole("textbox", { name: "Telefone" }), "8599")
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }))
    for (const mensagem of [
      "Informe o nome.",
      "Informe o nome da startup.",
      "Informe o seu papel na startup.",
      "Informe a cidade.",
      "Informe o telefone com DDD, com 10 ou 11 dígitos.",
      "Confirme que você tem 18 anos ou mais.",
    ])
      expect(screen.getByText(mensagem)).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Nome da startup" })).toHaveAccessibleDescription("Informe o nome da startup.")
    expect(marina().perfil).toBeNull()
    expect(push).not.toHaveBeenCalled()
  })

  it("chama pelo nome na fala, grava o perfil e segue para a trilha", async () => {
    entrarComo("marina")
    abrir(<TelaBoasVindas />)
    expect(fala()).toHaveTextContent("Para começar, como podemos chamar você?")
    await userEvent.type(screen.getByRole("textbox", { name: "Nome" }), "Marina Lopes")
    expect(fala()).toHaveTextContent("como podemos chamar você?")
    await userEvent.tab()
    expect(fala()).toHaveTextContent("Prazer, Marina! Agora me conte um pouco sobre a sua startup.")
    await userEvent.type(screen.getByRole("textbox", { name: "Nome da startup" }), "Horta Viva")
    await userEvent.type(screen.getByRole("textbox", { name: "Seu papel na startup" }), "Fundadora")
    await userEvent.type(screen.getByRole("textbox", { name: "Cidade" }), "Sobral")
    await userEvent.click(screen.getByRole("checkbox", { name: "Tenho 18 anos ou mais" }))
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }))
    expect(marina().perfil).toEqual(perfil)
    expect(push).toHaveBeenCalledWith("/jornada/trilha")
    expect(screen.getByRole("link", { name: "Ver meus documentos" })).toHaveAttribute("href", "/planos")
  })

  it("já preenchida, permite editar", () => {
    entrarComo("caio")
    abrir(<TelaBoasVindas />)
    expect(screen.getByRole("textbox", { name: "Nome da startup" })).toHaveValue("Maré Clara")
    expect(screen.getByRole("checkbox")).toBeChecked()
  })

  it("grava só o que mudou neste formulário", async () => {
    entrarComo("marina")
    salvarPerfil("marina", perfil)
    abrir(<TelaBoasVindas />)
    await userEvent.type(screen.getByRole("textbox", { name: "Telefone" }), "85999990000")
    // Outra aba trocou o nome da startup.
    act(() => salvarPerfil("marina", { ...perfil, startup: "Horta Alta" }))
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }))
    expect(marina().perfil).toEqual({ ...perfil, startup: "Horta Alta", telefone: "85999990000" })
  })
})

describe("trilha", () => {
  it("na primeira visita nenhuma vem marcada, e escolher leva ao mapa", async () => {
    entrarComo("marina")
    salvarPerfil("marina", perfil)
    abrir(<TelaTrilha />)
    expect(screen.queryByText("Trilha atual")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Seguir em Tração" }))
    expect(marina().trilha).toBe("tracao")
    expect(push).toHaveBeenCalledWith("/jornada")
  })

  it("trocar de trilha mantém as respostas", async () => {
    entrarComo("marina")
    salvarPerfil("marina", perfil)
    escolherTrilha("marina", "ideacao")
    responder("marina", "requisitos", "objetivos", "Texto")
    abrir(<TelaTrilha />)
    expect(screen.getByText("Trilha atual").closest("article")).toHaveTextContent("Ideação e Desenvolvimento")
    await userEvent.click(screen.getByRole("button", { name: "Seguir em Tração" }))
    expect(marina().documentos.requisitos.respostas).toEqual({ objetivos: "Texto" })
    expect(marina().perfil).toEqual(perfil)
  })
})

describe("mapa", () => {
  const completar = () => {
    entrarComo("marina")
    salvarPerfil("marina", perfil)
    escolherTrilha("marina", "ideacao")
  }

  it("mostra as 11 fases na ordem, com as ligações do plano da startup", () => {
    completar()
    abrir(<TelaMapa />)
    const fases = within(screen.getByRole("list")).getAllByRole("heading")
    expect(fases.map((f) => f.textContent)).toEqual([
      "Desenvolvimento de Hardware",
      "Descoberta do problema e do cliente",
      "Business Model Canvas",
      "Pesquisa e Benchmark",
      "Levantamento de Requisitos",
      "Prova de Conceito",
      "Design de Case e Mecânico",
      "Produto Mínimo Viável",
      "Propriedade Intelectual",
      "Retorno, fabricação e lançamento",
      "DemoDay",
    ])
    expect(within(screen.getByRole("list")).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(
      ["planos/prototipo-marina/mercado", "planos/prototipo-marina/sumario", "planos/prototipo-marina/fofa", "documentos/requisitos", "planos/prototipo-marina/operacional", "planos/prototipo-marina/relatorio"].map((rota) => `/${rota}`),
    )
    expect(fala()).toHaveTextContent("Olá, Marina! O seu próximo passo está logo abaixo.")
    const passo = within(screen.getByRole("region", { name: "Próximo passo" }))
    expect(passo.getByRole("link", { name: "Começar" })).toHaveAttribute("href", "/planos/prototipo-marina/capa")
    expect(screen.queryByText("Selos conquistados")).not.toBeInTheDocument()
    expect(screen.getByText(/Horta Viva, na trilha Ideação e Desenvolvimento\./)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Editar perfil" })).toHaveAttribute("href", "/jornada/boas-vindas")
    expect(screen.getByRole("link", { name: "Trocar trilha" })).toHaveAttribute("href", "/jornada/trilha")
  })

  it("Caio vê o parecer com o prazo e o selo da fase registrada; o aceite traz o selo do plano, e a reabertura o retira", () => {
    entrarComo("caio")
    abrir(<TelaMapa />)
    const passo = () => within(screen.getByRole("region", { name: "Próximo passo" }))
    const selos = () => within(screen.getByRole("region", { name: "Selos conquistados" })).getAllByRole("listitem").map((l) => l.querySelector("strong")!.textContent)
    expect(passo().getByRole("link", { name: "Ver parecer" })).toHaveAttribute("href", "/documentos/plano/parecer")
    expect(passo().getByText(`Faça os ajustes até ${formatarDataExtenso(hojeMais(10))}.`)).toBeInTheDocument()
    expect(selos()).toEqual(["Fundamentos de Hardware"])
    act(() => {
      enviar("caio", "plano")
      registrarParecer("caio", "plano", { resultado: "aceito", orientacao: "Pode seguir.", prazo: null })
    })
    expect(selos()).toEqual(["Fundamentos de Hardware", "Problema e Cliente"])
    // Com o Documento de Requisitos em avaliação, resta o Levantamento Técnico, que não tem fase.
    expect(passo().getByText("O seu Levantamento Técnico está em preenchimento.")).toBeInTheDocument()
    expect(passo().getByRole("link", { name: "Continuar" })).toHaveAttribute("href", "/documentos/levantamento")
    act(() => registrarParecer("caio", "plano", { resultado: "ajustes", orientacao: "Revise.", prazo: hojeMais(5) }))
    expect(selos()).toEqual(["Fundamentos de Hardware"])
  })

  it("sem equipe, as conclusões do CriarCE não contam", () => {
    entrarComo("caio")
    act(() => usePrototipo.setState(({ equipes }) => ({ equipes: { ...equipes, caio: null } })))
    abrir(<TelaMapa />)
    expect(screen.queryByText("Selos conquistados")).not.toBeInTheDocument()
  })

  it.each([
    ["Preencher Mercado", "em-preenchimento"],
    ["Começar", "em-preenchimento"],
    ["Ver Relatório", "nao-iniciado"],
  ])("%s deixa o plano %s", async (nome, situacao) => {
    completar()
    abrir(<TelaMapa />)
    const link = screen.getByRole("link", { name: nome })
    link.addEventListener("click", (e) => e.preventDefault())
    await userEvent.click(link)
    expect(marina().documentos.plano.situacao).toBe(situacao)
  })
})

describe("meus documentos", () => {
  const cartao = (nome: string) => screen.getByRole("heading", { name: nome }).closest("article")!
  const acao = (documento: string) => within(cartao(documento)).getAllByRole("link")[0]

  it("primeiro acesso: quatro cartões na ordem, Começar e a Lista de Compras sem ação", () => {
    entrarComo("marina")
    abrir(<DocumentosDoPrototipo />)
    expect(screen.getAllByRole("heading", { level: 2 }).map((t) => t.textContent)).toEqual([
      "Plano de Negócios",
      "Documento de Requisitos",
      "Levantamento Técnico",
      "Lista de Compras",
    ])
    expect(acao("Plano de Negócios")).toHaveAccessibleName("Começar: Plano de Negócios")
    expect(acao("Plano de Negócios")).toHaveAttribute("href", "/planos/prototipo-marina/capa")
    expect(acao("Documento de Requisitos")).toHaveAttribute("href", "/documentos/requisitos")
    expect(cartao("Lista de Compras")).toHaveTextContent("Aguardando o mentor")
    expect(within(cartao("Lista de Compras")).queryByRole("link")).not.toBeInTheDocument()
    expect(fala()).toHaveTextContent("Seu primeiro documento é o Plano de Negócios. Vamos começar?")
  })

  it("parecer com prazo vem primeiro, com o prazo por extenso", () => {
    entrarComo("caio")
    abrir(<DocumentosDoPrototipo />)
    expect(fala()).toHaveTextContent(
      `Caio, o parecer do seu Plano de Negócios chegou. Vale começar por ele, porque os ajustes têm prazo até ${formatarDataExtenso(hojeMais(10))}.`,
    )
    expect(acao("Plano de Negócios")).toHaveAccessibleName("Ver parecer: Plano de Negócios")
    expect(acao("Plano de Negócios")).toHaveAttribute("href", "/documentos/plano/parecer")
    expect(acao("Documento de Requisitos")).toHaveAccessibleName("Abrir: Documento de Requisitos")
    expect(acao("Documento de Requisitos")).toHaveAttribute("href", "/documentos/requisitos/relatorio")
    expect(acao("Levantamento Técnico")).toHaveAccessibleName("Continuar: Levantamento Técnico")
  })

  it("em preenchimento vem antes de não iniciado", () => {
    entrarComo("marina")
    responder("marina", "levantamento", "contexto", "Texto")
    abrir(<DocumentosDoPrototipo />)
    expect(fala()).toHaveTextContent("Marina, o seu Levantamento Técnico está em preenchimento.")
  })

  it("com o plano enviado, aponta o próximo não iniciado e abre o relatório", () => {
    entrarComo("marina")
    enviar("marina", "plano")
    abrir(<DocumentosDoPrototipo />)
    expect(fala()).toHaveTextContent("Marina, o próximo é o Documento de Requisitos. Vamos começar?")
    expect(acao("Plano de Negócios")).toHaveAttribute("href", "/planos/prototipo-marina/relatorio")
  })

  it("com tudo em avaliação ou aceito, a fala informa que está em dia", () => {
    entrarComo("marina")
    for (const tipo of ["plano", "requisitos", "levantamento"] as const) enviar("marina", tipo)
    registrarParecer("marina", "plano", { resultado: "aceito", orientacao: "Muito bom.", prazo: null })
    abrir(<DocumentosDoPrototipo />)
    expect(fala()).toHaveTextContent("Seus documentos estão em dia. Enquanto isso, você pode rever o mapa da jornada.")
    expect(acao("Plano de Negócios")).toHaveAccessibleName("Ver documento: Plano de Negócios")
    expect(acao("Plano de Negócios")).toHaveAttribute("href", "/documentos/plano/parecer")
  })
})

describe("rota /planos", () => {
  it("fora do protótipo continua sendo a lista de planos", async () => {
    const { default: PlanosPage } = await import("@/app/(dashboard)/planos/page")
    render(
      <ComQuery>
        <PlanosPage />
      </ComQuery>,
    )
    expect(screen.getByRole("heading", { name: "Meus documentos" })).toBeInTheDocument()
  })

  it("no protótipo é Meus documentos, com a barra da jornada no lugar da casca", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    vi.resetModules()
    vi.doMock("next/navigation", () => ({ useRouter: () => ({ push, replace }), usePathname: () => "/planos/" }))
    const { default: PlanosPage } = await import("@/app/(dashboard)/planos/page")
    const { default: DashboardLayout } = await import("@/app/(dashboard)/layout")
    const { entrarComo } = await import("@/features/prototipo/store")
    const { ComQuery } = await import("@/features/__tests__/com-query")
    entrarComo("marina")
    render(
      <ComQuery>
        <DashboardLayout>
          <PlanosPage />
        </DashboardLayout>
      </ComQuery>,
    )
    expect(screen.getByRole("heading", { name: "Meus documentos" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Meus documentos" })).toHaveAttribute("aria-current", "page")
    expect(screen.getAllByRole("banner")).toHaveLength(1)
    expect(screen.getAllByRole("main")).toHaveLength(1)
    vi.unstubAllEnvs()
  })
})

describe("rotas da jornada", () => {
  it("no protótipo, a jornada vem da store, sem pedidos à API", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    vi.resetModules()
    const pedidos = vi.fn()
    vi.stubGlobal("fetch", pedidos)
    const { default: JornadaLayout } = await import("@/app/jornada/layout")
    const { TelaTrilha } = await import("@/features/jornada/components/TelaTrilha")
    const { TelaMapa } = await import("@/features/jornada/components/TelaMapa")
    const { entrarComo, usePrototipo } = await import("@/features/prototipo/store")
    const { ComQuery } = await import("@/features/__tests__/com-query")
    entrarComo("caio")
    render(
      <ComQuery>
        <JornadaLayout>
          <TelaTrilha />
          <TelaMapa />
        </JornadaLayout>
      </ComQuery>,
    )
    expect(screen.getByRole("link", { name: "Trocar trilha" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Equipe" })).toHaveAttribute("href", "/equipe")
    expect(screen.getByText("A trilha vale para toda a equipe.")).toBeInTheDocument()
    expect(screen.getByText("Trilha atual")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Seguir em Ideação" }))
    await waitFor(() => expect(push).toHaveBeenCalledWith("/jornada"))
    expect(usePrototipo.getState().startups.caio.trilha).toBe("ideacao")
    expect(pedidos).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
})
