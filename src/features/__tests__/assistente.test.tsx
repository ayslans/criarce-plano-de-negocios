import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { ComQuery } from "@/features/__tests__/com-query"
import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"
import { FormularioOperacional } from "@/features/estrategico/components/FormularioOperacional"
import { planoPadrao } from "@/features/plano/schema"
import { usePrototipo } from "@/features/prototipo/store"
import { comToken } from "@/lib/__tests__/com-token"
import { usePlanStore } from "@/stores/usePlanStore"

const demo = vi.hoisted(() => ({ ativo: false }))
vi.mock("next/navigation", () => ({ usePathname: () => "/planos/p1/operacional", useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))
vi.mock("@/features/plano/cliente-planos", async (original) => ({
  ...(await original<typeof import("@/features/plano/cliente-planos")>()),
  get modoDemo() {
    return demo.ativo
  },
}))

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })
const SUGESTAO = {
  campos: [
    { id: "capacidadeMaxima", valores: ["Até [quantidade] sensores por dia"] },
    { id: "volumeInicial", valores: ["Texto novo"] },
  ],
  fontes: [{ arquivo: "guia.pdf", pagina: 3 }, { arquivo: "notas.txt", pagina: null }],
}

let estado: { disponivel: boolean; consentido: boolean }
const sugerir = vi.fn<(init: RequestInit) => Response | Promise<Response>>()
const naApi = vi.fn((url: string, init?: RequestInit) => {
  if (url === "/api/plans/p1/sugestoes") return sugerir(init!)
  if (url !== "/api/assistente") return json({})
  if (init?.method) estado = { ...estado, consentido: init.method === "POST" }
  return json(estado)
})
const pedidos = (metodo?: string) => naApi.mock.calls.filter(([url, init]) => url === "/api/assistente" && init?.method === metodo)

beforeEach(() => {
  demo.ativo = false
  estado = { disponivel: true, consentido: true }
  sugerir.mockReset().mockImplementation(() => json(SUGESTAO))
  naApi.mockClear()
  vi.stubGlobal("fetch", vi.fn(comToken(async (url, init) => naApi(url, init))))
  usePlanStore.setState(usePlanStore.getInitialState())
  const plano = planoPadrao("Teste")
  usePlanStore.getState().hidratar({
    ...plano,
    id: "p1",
    operacional: { ...plano.operacional, volumeInicial: "Texto da pessoa" },
    fofa: { ...plano.fofa, forcas: ["Equipe experiente"] },
  })
})
afterEach(() => vi.unstubAllGlobals())

const emTela = (tela: ReactNode) => render(<DashboardLayout>{tela}</DashboardLayout>, { wrapper: ComQuery })
const botao = (secao = "Processo operacional") => screen.findByRole("button", { name: `Sugerir com IA: ${secao}` })
const abrir = async (secao?: string) => {
  const user = userEvent.setup()
  await user.click(await botao(secao))
  return { user, dialogo: within(await screen.findByRole("dialog")) }
}
const espiarAtualizacao = () => {
  const espia = vi.fn(usePlanStore.getState().atualizarSecao)
  usePlanStore.setState({ atualizarSecao: espia })
  return espia
}

it("sem IA no servidor, o botão não aparece", async () => {
  estado.disponivel = false
  emTela(<FormularioOperacional />)
  await waitFor(() => expect(pedidos()).toHaveLength(1))
  expect(screen.queryByRole("button", { name: /Sugerir com IA/ })).toBeNull()
})

it("na demonstração, o botão não aparece e nada é pedido", async () => {
  demo.ativo = true
  usePrototipo.setState({ sessao: "caio" })
  emTela(<FormularioOperacional />)
  expect(await screen.findByRole("textbox", { name: /Capacidade máxima/ })).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: /Sugerir com IA/ })).toBeNull()
  expect(pedidos()).toHaveLength(0)
})

it("no primeiro uso, só gera depois da autorização", async () => {
  estado.consentido = false
  emTela(<FormularioOperacional />)
  const { user, dialogo } = await abrir()
  expect(dialogo.getByText(/envia à OpenAI, empresa que processa dados fora do Brasil/)).toHaveTextContent(
    "o que você já escreveu na seção em que pedir a sugestão, no Plano de Negócios, no Documento de Requisitos ou no Levantamento Técnico.",
  )

  await user.click(dialogo.getByRole("button", { name: "Agora não" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(pedidos("POST")).toHaveLength(0)
  expect(sugerir).not.toHaveBeenCalled()
  expect(await botao()).toHaveFocus()

  const segunda = await abrir()
  await user.dblClick(segunda.dialogo.getByRole("button", { name: "Concordo e continuar" }))
  expect(await segunda.dialogo.findByRole("textbox", { name: /Capacidade máxima/ })).toBeInTheDocument()
  expect(pedidos("POST").map(([, init]) => init?.body)).toEqual(['{"versao":2}'])
  expect(sugerir).toHaveBeenCalledTimes(1)
})

it("envia os textos da tela e aplica só o que foi marcado, com a edição", async () => {
  emTela(<FormularioOperacional />)
  const { user, dialogo } = await abrir()
  const capacidade = await dialogo.findByRole("checkbox", { name: /Capacidade máxima/ })
  expect(capacidade).toBeChecked()
  expect(dialogo.getByRole("checkbox", { name: "Volume inicial esperado" })).not.toBeChecked()
  expect(dialogo.getByText(/Texto da pessoa/)).toBeInTheDocument()
  expect(dialogo.getByText("Materiais consultados: guia.pdf, página 3; notas.txt")).toBeInTheDocument()
  expect(JSON.parse(sugerir.mock.calls[0][0].body as string)).toEqual({
    bloco: "processo",
    rascunho: { capacidadeMaxima: [], volumeInicial: ["Texto da pessoa"], estoquesIniciais: [] },
  })

  expect(dialogo.getByText("Falta completar: [quantidade]")).toBeInTheDocument()
  const texto = dialogo.getByRole("textbox", { name: /Capacidade máxima/ })
  await user.clear(texto)
  await user.type(texto, "Até 40 por dia")
  expect(dialogo.queryByText(/Falta completar/)).toBeNull()

  await user.click(dialogo.getByRole("button", { name: "Aplicar selecionadas" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(usePlanStore.getState().plano?.operacional).toMatchObject({ capacidadeMaxima: "Até 40 por dia", volumeInicial: "Texto da pessoa" })
  expect(screen.getByRole("textbox", { name: /Capacidade máxima/ })).toHaveValue("Até 40 por dia")
})

it("texto apagado no diálogo não esvazia o campo", async () => {
  emTela(<FormularioOperacional />)
  const { user, dialogo } = await abrir()
  await user.click(await dialogo.findByRole("checkbox", { name: "Volume inicial esperado" }))
  await user.clear(dialogo.getByRole("textbox", { name: /Volume inicial/ }))
  await user.click(dialogo.getByRole("button", { name: "Aplicar selecionadas" }))
  expect(usePlanStore.getState().plano?.operacional.volumeInicial).toBe("Texto da pessoa")
})

it("na FOFA, acrescenta à lista os itens marcados", async () => {
  sugerir.mockImplementation(() => json({ campos: [{ id: "forcas", valores: ["Produto acessível", "Suporte próximo"] }], fontes: [] }))
  emTela(<FormularioFofa />)
  const { user, dialogo } = await abrir("Forças")
  await user.click(await dialogo.findByRole("checkbox", { name: "Forças, proposta 1" }))
  await user.click(dialogo.getByRole("button", { name: "Aplicar selecionadas" }))
  expect(usePlanStore.getState().plano?.fofa.forcas).toEqual(["Equipe experiente", "Suporte próximo"])
  expect(await screen.findByRole("textbox", { name: "Forças, item 2" })).toHaveValue("Suporte próximo")
})

it("fechar sem aplicar não altera o plano", async () => {
  const espia = espiarAtualizacao()
  emTela(<FormularioOperacional />)
  const { user, dialogo } = await abrir()
  await user.type(await dialogo.findByRole("textbox", { name: /Capacidade máxima/ }), " editado")
  await user.click(dialogo.getByRole("button", { name: "Fechar" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(espia).not.toHaveBeenCalled()
})

it("autorização retirada em outra aba volta ao texto de consentimento", async () => {
  sugerir.mockImplementation(() => json({ erro: "Autorize o uso da IA para continuar." }, 403))
  emTela(<FormularioOperacional />)
  const { dialogo } = await abrir()
  expect(await dialogo.findByRole("button", { name: "Concordo e continuar" })).toBeInTheDocument()
  expect(dialogo.queryByRole("alert")).toBeNull()
})

it.each([422, 429, 502])("falha %i mostra a mensagem do servidor e permite tentar de novo", async (status) => {
  sugerir.mockImplementationOnce(() => json({ erro: `Motivo ${status}.` }, status))
  emTela(<FormularioOperacional />)
  const { user, dialogo } = await abrir()
  expect(await dialogo.findByRole("alert")).toHaveTextContent(`Motivo ${status}.`)
  await user.dblClick(dialogo.getByRole("button", { name: "Tentar novamente" }))
  expect(await dialogo.findByRole("textbox", { name: /Capacidade máxima/ })).toBeInTheDocument()
  expect(sugerir).toHaveBeenCalledTimes(2)
  expect(dialogo.queryByRole("alert")).toBeNull()
})

it("resposta sem propostas orienta a detalhar o resumo", async () => {
  sugerir.mockImplementation(() => json({ campos: [], fontes: [] }))
  emTela(<FormularioOperacional />)
  const { dialogo } = await abrir()
  expect(await dialogo.findByText(/Detalhe o Resumo do negócio/)).toBeInTheDocument()
})

it("dois cliques geram um pedido, e fechar o cancela sem deixar resultado para depois", async () => {
  let responder: (r: Response) => void = () => {}
  sugerir.mockImplementationOnce(() => new Promise((r) => (responder = r)))
  emTela(<FormularioOperacional />)
  const user = userEvent.setup()
  await user.dblClick(await botao())
  expect(await screen.findByText(/Preparando sugestões/)).toBeInTheDocument()
  expect(sugerir).toHaveBeenCalledTimes(1)

  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(sugerir.mock.calls[0][0].signal?.aborted).toBe(true)
  responder(json({ campos: [{ id: "capacidadeMaxima", valores: ["Atrasada"] }], fontes: [] }))

  sugerir.mockImplementationOnce(() => new Promise(() => {}))
  await user.click(await botao())
  expect(await screen.findByText(/Preparando sugestões/)).toBeInTheDocument()
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByDisplayValue("Atrasada")).toBeNull()
})

it("retirar o consentimento avisa o servidor e fecha", async () => {
  emTela(<FormularioOperacional />)
  const { user, dialogo } = await abrir()
  await user.click(await dialogo.findByRole("button", { name: "Retirar consentimento" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(pedidos("DELETE")).toHaveLength(1)

  const depois = await abrir()
  expect(depois.dialogo.getByRole("button", { name: "Concordo e continuar" })).toBeInTheDocument()
})
