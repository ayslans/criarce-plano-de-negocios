import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { FormularioCapa } from "@/features/estrategico/components/FormularioCapa"
import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"
import { FormularioInvestimentos } from "@/features/financeiro/components/FormularioInvestimentos"
import { FormularioSazonalidade } from "@/features/financeiro/components/FormularioSazonalidade"
import { PlanoCarregado } from "@/features/plano/components/PlanoCarregado"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const caminho = vi.hoisted(() => ({ atual: "/planos/p1/capa" }))
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "p1" }), usePathname: () => caminho.atual, useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))
// Sem o roteador do Next, o clique só chama onNavigate, como na navegação de verdade.
vi.mock("next/link", () => ({
  default: ({ href, onNavigate, prefetch, ...props }: { href: string; onNavigate?: () => void; prefetch?: boolean }) => (
    <a href={href} data-prefetch={prefetch} {...props} onClick={(e) => (e.preventDefault(), onNavigate?.())} />
  ),
}))

const DOC = "00000000-0000-4000-8000-000000000001"
const ALTERADA = "Esta seção mudou em outra janela ou por um colega. O seu texto está na tela e ainda não foi salvo."
const SALVO = "Este é o texto salvo. O seu continua guardado nesta aba."

const estado = () => usePlanStore.getState()
const plano = (empresa = "") => {
  const base = { ...planoPadrao("Teste"), id: "p1" }
  return { ...base, capa: { ...base.capa, empresa } }
}
const lido = (corpo: unknown, n: number, doc = DOC) => ({ ok: true, status: 200, headers: new Headers({ "Plano-Versao": `${doc}.${n}` }), json: async () => corpo })
const recusa = (motivo: string) => ({ ok: false, status: 409, headers: new Headers(), json: async () => ({ erro: "Recusado.", motivo }) })

let servidor: { ler: () => unknown; gravar: () => unknown }
const envios = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (init?.method === "PATCH") return servidor.gravar()
  return url === "/api/plans/p1" ? servidor.ler() : { ok: false, status: 404, json: async () => ({}) }
})

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(fetchMock as never))
  responderToken(200)
  await renovarToken()
  fetchMock.mockClear()
  usePlanStore.setState(usePlanStore.getInitialState())
  caminho.atual = "/planos/p1/capa"
  servidor = { ler: () => lido(plano(), 1), gravar: () => recusa("secao_alterada") }
})
afterEach(() => vi.unstubAllGlobals())

let irPara: (tela: ReactNode, rota: string) => void
const client = () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } })
async function abrir(tela: ReactNode, rota: string, query = client()) {
  caminho.atual = rota
  const { rerender } = render(<DashboardLayout><PlanoCarregado>{tela}</PlanoCarregado></DashboardLayout>, {
    wrapper: ({ children }) => <QueryClientProvider client={query}>{children}</QueryClientProvider>,
  })
  await screen.findByRole("heading", { level: 1 })
  irPara = (outra, destino) => {
    caminho.atual = destino
    rerender(<DashboardLayout><PlanoCarregado>{outra}</PlanoCarregado></DashboardLayout>)
  }
  return userEvent.setup()
}
const empresa = () => screen.getByRole("textbox", { name: /Nome da empresa/ })
const botao = (name: string) => screen.getByRole("button", { name })
const aviso = () => screen.findByText(ALTERADA, undefined, { timeout: 3000 })

async function capaEmConflito() {
  const user = await abrir(<FormularioCapa />, "/planos/p1/capa")
  await user.type(empresa(), "Meu texto")
  await user.tab()
  await aviso()
  servidor.ler = () => lido(plano("Texto do colega"), 5)
  return user
}

describe("aviso de seção alterada", () => {
  it("é anunciado uma vez, sem tirar o foco do campo, e a situação pede a escolha", async () => {
    const user = await abrir(<FormularioCapa />, "/planos/p1/capa")
    await user.type(empresa(), "Meu texto")
    await user.tab()
    const outro = screen.getByRole("textbox", { name: /Nome do empreendedor/ })
    expect(outro).toHaveFocus()

    expect((await aviso()).closest("[role=alert]")).not.toBeNull()
    expect(screen.getAllByRole("alert")).toHaveLength(1)
    expect(outro).toHaveFocus()
    expect(empresa()).toHaveValue("Meu texto")
    expect(screen.getByRole("status")).toHaveTextContent("Não salvo, escolha o texto")
  })

  it("por teclado: ver o texto do colega, voltar ao meu, ver de novo e usar este texto", async () => {
    const user = await capaEmConflito()
    botao("Ver o texto do colega").focus()
    await user.keyboard("{Enter}")

    expect(await screen.findByText(SALVO)).toBeInTheDocument()
    expect(empresa()).toHaveValue("Texto do colega")
    expect(empresa()).toHaveAttribute("readonly")
    // O foco vai para a ação que não descarta nada.
    expect(botao("Voltar ao meu")).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(await screen.findByText(ALTERADA)).toBeInTheDocument()
    expect(empresa()).toHaveValue("Meu texto")
    expect(empresa()).not.toHaveAttribute("readonly")
    expect(botao("Ver o texto do colega")).toHaveFocus()

    await user.keyboard("{Enter}")
    await screen.findByText(SALVO)
    await user.tab({ shift: true })
    await user.keyboard("{Enter}")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(empresa()).toHaveValue("Texto do colega")
    expect(empresa()).not.toHaveAttribute("readonly")
    expect(document.activeElement).toContainElement(empresa())
    expect(screen.getByRole("status")).toHaveTextContent("Salvo")
    expect(envios()).toHaveLength(1)
  })

  it("com o texto salvo na tela, as abas e a ajuda abrem, para ler tudo antes de escolher", async () => {
    const user = await abrir(<FormularioSazonalidade />, "/planos/p1/financeiro/sazonalidade")
    await user.type(screen.getByRole("textbox", { name: "Variação do custo fixo, Ano 1" }), "3")
    await user.tab()
    await aviso()
    const doColega = plano()
    doColega.financeiro.sazonalidade.anos[1].variacaoCustoFixo = 0.07
    servidor.ler = () => lido(doColega, 5)
    await user.click(botao("Ver o texto do colega"))
    await screen.findByText(SALVO)

    // O user-event trata como desligado tudo o que está no fieldset; o navegador só desliga controles nativos.
    const ano2 = screen.getByRole("tab", { name: "Ano 2" })
    act(() => ano2.focus())
    expect(ano2).toHaveFocus()
    fireEvent.click(ano2)
    expect(ano2).toHaveAttribute("aria-selected", "true")
    const campo = screen.getByRole("textbox", { name: "Variação do custo fixo, Ano 2" })
    expect(campo).toHaveDisplayValue(/^7/)
    expect(campo).toHaveAttribute("readonly")

    const ajuda = botao("Como preencher: Projeção por ano")
    act(() => ajuda.focus())
    expect(ajuda).toHaveFocus()
    fireEvent.click(ajuda)
    expect(await screen.findByRole("dialog", { name: "Projeção por ano" })).toBeInTheDocument()
    expect(envios()).toHaveLength(1)
  })

  it("Manter o meu grava sobre a versão lida, e o foco volta ao conteúdo", async () => {
    const user = await capaEmConflito()
    servidor.gravar = () => lido(plano("Meu texto"), 6)
    botao("Manter o meu").focus()
    await user.keyboard("{Enter}")
    await waitFor(() => expect(estado().dirty.size).toBe(0))
    expect(envios()[1][1]?.headers).toMatchObject({ "plano-base": `${DOC}.5` })
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(document.activeElement).toContainElement(empresa())
    expect(empresa()).toHaveValue("Meu texto")
  })

  it.each(["Ver o texto do colega", "Manter o meu"])("%s sem rede mantém o texto e explica; depois funciona", async (acao) => {
    const user = await capaEmConflito()
    const { ler } = servidor
    servidor.ler = () => Promise.reject(new TypeError("Failed to fetch"))
    await user.click(botao(acao))
    expect(await screen.findByText("Não foi possível ler o texto salvo. O seu continua na tela. Tente novamente.")).toBeInTheDocument()
    expect(empresa()).toHaveValue("Meu texto")
    expect(screen.getByText(ALTERADA)).toBeInTheDocument()

    Object.assign(servidor, { ler, gravar: () => lido(plano("Meu texto"), 6) })
    await user.click(botao(acao))
    await waitFor(() => expect(screen.queryByText(/Não foi possível ler/)).not.toBeInTheDocument())
    expect(screen.queryByText(ALTERADA)).not.toBeInTheDocument()
  })

  it("um clique duplo em Ver o texto do colega não descarta o texto da pessoa", async () => {
    const user = await capaEmConflito()
    await user.click(botao("Ver o texto do colega"))
    await screen.findByText(SALVO)
    act(() => void botao("Usar este texto").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 })))
    expect(estado().conflitos.capa?.meu).toMatchObject({ empresa: "Meu texto" })
  })

  it("voltar ao meu devolve o valor inválido que só o formulário tinha", async () => {
    const user = await abrir(<FormularioInvestimentos />, "/planos/p1/financeiro/investimentos")
    const campo = () => screen.getByRole("textbox", { name: "Vendas a prazo (% das vendas)" })
    const digitar = async (texto: string) => {
      await user.clear(campo())
      await user.type(campo(), texto)
      await user.tab()
    }
    await digitar("40")
    await aviso()
    await digitar("400")
    const [exibido, erro] = [(campo() as HTMLInputElement).value, campo().getAttribute("aria-invalid")]
    expect(estado().rascunhoInvalido).toBe(true)

    await user.click(botao("Ver o texto do colega"))
    await screen.findByText(SALVO)
    expect(campo()).toHaveAttribute("readonly")
    expect(campo()).not.toHaveValue(exibido)
    await user.click(botao("Voltar ao meu"))

    expect(campo()).toHaveValue(exibido)
    await waitFor(() => expect(campo()).toHaveAttribute("aria-invalid", erro))
    expect(estado().rascunhoInvalido).toBe(true)
    expect(estado().plano?.financeiro.prazosEstoques.percentualPrazoVenda).toBe(40)
  })

  it("voltar ao meu devolve o item ainda em branco da lista", async () => {
    const user = await abrir(<FormularioFofa />, "/planos/p1/fofa")
    await user.click(botao("Adicionar item em Forças"))
    await user.type(screen.getByRole("textbox", { name: "Forças, item 1" }), "Equipe")
    await user.tab()
    await aviso()
    await user.click(botao("Adicionar item em Forças"))
    await user.click(botao("Ver o texto do colega"))
    await screen.findByText(SALVO)
    expect(screen.queryByRole("textbox", { name: "Forças, item 1" })).not.toBeInTheDocument()
    await user.click(botao("Voltar ao meu"))
    expect(screen.getByRole("textbox", { name: "Forças, item 1" })).toHaveValue("Equipe")
    expect(screen.getByRole("textbox", { name: "Forças, item 2" })).toHaveValue("")
  })

  it("duas seções em conflito têm um aviso cada, com o nome; a de outra tela leva até ela", async () => {
    const user = await capaEmConflito()
    act(() => estado().atualizarSecao("fofa", { ...estado().plano!.fofa, forcas: ["Minha"] }))
    await waitFor(() => expect(screen.getAllByText(ALTERADA)).toHaveLength(2), { timeout: 3000 })
    const [capa, fofa] = screen.getAllByRole("alert")
    expect(capa).toHaveTextContent("Capa")
    expect(within(fofa).getByRole("link", { name: "Análise FOFA" })).toHaveAttribute("href", "/planos/p1/fofa")

    // Escolher na seção de outra tela não refaz o formulário desta.
    const campo = empresa()
    await user.click(screen.getAllByRole("button", { name: "Ver o texto do colega" })[1])
    await screen.findByText(SALVO)
    expect(empresa()).toBe(campo)
    expect(campo).not.toHaveAttribute("readonly")
  })
})

describe("avisos do documento inteiro", () => {
  it("quem saiu da equipe vê o aviso, pode copiar o texto e, ao sair, lê tudo de novo do servidor", async () => {
    const query = client()
    query.setQueryData(["plans"], [])
    servidor.gravar = () => recusa("fora_da_equipe")
    const user = await abrir(<FormularioCapa />, "/planos/p1/capa", query)
    await user.type(empresa(), "Meu texto")
    await user.tab()

    const texto = await screen.findByText(/^Você não participa mais desta equipe\./, undefined, { timeout: 3000 })
    expect(texto).toHaveTextContent("Você não participa mais desta equipe. O texto não foi gravado. Copie o que precisar antes de sair desta tela.")
    expect(screen.queryByRole("button", { name: "Manter o meu" })).not.toBeInTheDocument()
    expect(empresa()).toHaveValue("Meu texto")
    expect(screen.getByRole("status")).toHaveTextContent("Não salvo")
    expect(query.getQueryData(["plans"])).toBeUndefined()

    servidor.ler = () => lido(plano("Pessoal"), 2, "00000000-0000-4000-8000-000000000002")
    await user.click(screen.getByRole("link", { name: "Ver meus documentos" }))
    await waitFor(() => expect(empresa()).toHaveValue("Pessoal"))
    expect(estado().dirty.size).toBe(0)
  })

  it("outro documento: o texto fica na tela e nada é gravado", async () => {
    const user = await capaEmConflito()
    servidor.ler = () => lido(plano("Texto do colega"), 5, "00000000-0000-4000-8000-000000000002")
    servidor.gravar = () => recusa("outro_documento")
    await user.click(botao("Manter o meu"))
    expect(
      await screen.findByText("Este plano mudou de lugar. O texto não foi gravado. Copie o que precisar antes de sair desta tela."),
    ).toBeInTheDocument()
    expect(screen.queryByText(ALTERADA)).not.toBeInTheDocument()
    expect(empresa()).toHaveValue("Meu texto")
    expect(envios()).toHaveLength(2)
  })

  it("lista todas as seções com texto não salvo, inclusive a que esperava uma escolha, com link até cada uma", async () => {
    const user = await capaEmConflito()
    servidor.gravar = () => recusa("fora_da_equipe")
    act(() => estado().atualizarSecao("fofa", { ...estado().plano!.fofa, forcas: ["Minha"] }))
    await screen.findByText(/^Você não participa mais desta equipe\./, undefined, { timeout: 3000 })
    const lista = screen.getByText(/^Texto não salvo em:/)
    expect(lista).toHaveTextContent("Texto não salvo em: Capa, Análise FOFA.")
    expect(within(lista).getByRole("link", { name: "Capa" })).toHaveAttribute("href", "/planos/p1/capa")
    expect(within(lista).getByRole("link", { name: "Análise FOFA" })).toHaveAttribute("href", "/planos/p1/fofa")
    expect(screen.getAllByRole("alert")).toHaveLength(1)

    // A que ainda nem foi enviada também seria descartada.
    act(() => estado().atualizarSecao("parecer", { ...estado().plano!.parecer }))
    expect(lista).toHaveTextContent("Texto não salvo em: Capa, Análise FOFA, Parecer do consultor.")
    expect(within(lista).getByRole("link", { name: "Parecer do consultor" })).toHaveAttribute("href", "/planos/p1/relatorio")
    await user.click(within(lista).getByRole("link", { name: "Análise FOFA" }))
    expect(estado().dirty.size).toBe(3)
  })

  it("o aviso continua o mesmo ao mudar de tela no plano, para não ser anunciado de novo", async () => {
    await capaEmConflito()
    const antes = screen.getByRole("alert")
    irPara(<FormularioFofa />, "/planos/p1/fofa")
    expect(await screen.findByRole("button", { name: "Adicionar item em Forças" })).toBeInTheDocument()
    expect(screen.getByRole("alert")).toBe(antes)
    expect(within(antes).getByRole("link", { name: "Capa" })).toBeInTheDocument()
  })

  it("o texto por salvar aparece mesmo quando o plano não pode mais ser lido", async () => {
    estado().hidratar({ ...plano(), versao: `${DOC}.1` })
    estado().atualizarSecao("capa", { ...estado().plano!.capa, empresa: "Meu texto" })
    estado().hidratar({ ...plano(), id: "p2" })
    servidor.ler = () => ({ ok: false, status: 404, headers: new Headers(), json: async () => ({}) })
    servidor.gravar = () => recusa("fora_da_equipe")
    await abrir(<FormularioCapa />, "/planos/p1/capa")
    expect(empresa()).toHaveValue("Meu texto")
    expect(await screen.findByText(/^Você não participa mais desta equipe\./, undefined, { timeout: 3000 })).toBeInTheDocument()
    expect(empresa()).toHaveValue("Meu texto")
  })
})