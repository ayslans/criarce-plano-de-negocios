import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { FaixaSituacao } from "@/features/documentos/components/FaixaSituacao"
import { trechoNaoEnviado } from "@/features/documentos/trecho"
import { FormularioCapa } from "@/features/estrategico/components/FormularioCapa"
import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"
import { FormularioMarketing } from "@/features/estrategico/components/FormularioMarketing"
import { FormularioSumario } from "@/features/estrategico/components/FormularioSumario"
import { FormularioTributos } from "@/features/financeiro/components/FormularioTributos"
import { PlanoCarregado } from "@/features/plano/components/PlanoCarregado"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, pedidoDeDocumentos, responderDocumento, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const caminho = vi.hoisted(() => ({ atual: "/planos/p1/capa" }))
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "p1" }), usePathname: () => caminho.atual, useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const DOC = "00000000-0000-4000-8000-000000000001"
const EM_AVALIACAO = "Este documento está em avaliação. A edição volta quando o parecer chegar."
const NAO_ENTROU = "O que você escreveu e não entrou no envio"

const estado = () => usePlanStore.getState()
const plano = (empresa = "") => {
  const base = { ...planoPadrao("Teste"), id: "p1" }
  return { ...base, capa: { ...base.capa, empresa } }
}
const lido = (corpo: unknown, n: number) => ({ ok: true, status: 200, headers: new Headers({ "Plano-Versao": `${DOC}.${n}` }), json: async () => corpo })
const recusa = (motivo: string) => ({ ok: false, status: 409, headers: new Headers(), json: async () => ({ erro: "Recusado.", motivo }) })

let servidor: { ler: () => unknown; gravar: () => unknown }
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (init?.method === "PATCH") return servidor.gravar()
  if (url === "/api/assistente") return { ok: true, status: 200, json: async () => ({ disponivel: true, consentido: true }) }
  return url === "/api/plans/p1" ? servidor.ler() : { ok: false, status: 404, json: async () => ({}) }
})
const envios = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(fetchMock as never))
  responderToken(200)
  responderDocumento()
  await renovarToken()
  fetchMock.mockClear()
  usePlanStore.setState(usePlanStore.getInitialState())
  servidor = { ler: () => lido(plano("Texto enviado"), 1), gravar: () => recusa("documento_em_avaliacao") }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function abrir(tela: ReactNode, rota = "/planos/p1/capa") {
  caminho.atual = rota
  const query = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } })
  render(<DashboardLayout><PlanoCarregado>{tela}</PlanoCarregado></DashboardLayout>, {
    wrapper: ({ children }) => <QueryClientProvider client={query}>{children}</QueryClientProvider>,
  })
  await screen.findByRole("heading", { level: 1 })
  return userEvent.setup()
}
const empresa = () => screen.getByRole("textbox", { name: /Nome da empresa/ })
const semRede = async () => {
  throw new TypeError("Failed to fetch")
}
const emAvaliacao = { situacao: "em-avaliacao", planoId: "p1", impedimento: null }
const voltarAAba = () => act(async () => (focusManager.setFocused(false), focusManager.setFocused(true)))

describe("faixa com a situação", () => {
  it.each([
    ["em-avaliacao", EM_AVALIACAO],
    ["aceito", "Este documento foi aceito e fica só para leitura."],
  ] as const)("%s", (situacao, texto) => {
    render(<FaixaSituacao situacao={situacao} prazo={null} />)
    expect(screen.getByText(texto)).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("nos ajustes, traz o prazo e leva ao parecer", () => {
    const { rerender } = render(<FaixaSituacao situacao="ajustes" prazo="2099-01-15" />)
    expect(screen.getByText("Faça os ajustes até 15 de janeiro de 2099.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ver parecer" })).toHaveAttribute("href", "/documentos/plano/parecer")
    rerender(<FaixaSituacao situacao="ajustes" prazo="2020-01-15" />)
    expect(screen.getByText("O prazo era 15 de janeiro de 2020. Você ainda pode ajustar e enviar.")).toBeInTheDocument()
  })

  it("não aparece em preenchimento", () => {
    const { container } = render(<FaixaSituacao situacao="em-preenchimento" prazo={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe("durante a avaliação", () => {
  beforeEach(() => void responderDocumento(emAvaliacao))

  it("o texto fica selecionável e sem edição, e a navegação não pede para salvar", async () => {
    await abrir(<FormularioSumario />, "/planos/p1/sumario")
    expect(await screen.findByText(EM_AVALIACAO)).toBeInTheDocument()
    for (const campo of screen.getAllByRole("textbox")) {
      expect(campo).toHaveAttribute("readonly")
      expect(campo).toBeEnabled()
    }
    expect(screen.getByRole("button", { name: "Continuar" })).toBeEnabled()
  })

  it("abre mesmo se a releitura chegar igual e no mesmo milissegundo", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    await abrir(<FormularioCapa />)
    await waitFor(() => expect(empresa()).toHaveValue("Texto enviado"))
    expect(empresa()).toHaveAttribute("readonly")
  })

  it("os demais controles ficam desligados", async () => {
    await abrir(<FormularioMarketing />, "/planos/p1/marketing")
    await screen.findByText(EM_AVALIACAO)
    for (const papel of ["checkbox", "combobox"]) for (const controle of screen.getAllByRole(papel)) expect(controle).toBeDisabled()
  })

  it("as listas não ganham nem perdem itens", async () => {
    await abrir(<FormularioFofa />, "/planos/p1/fofa")
    await screen.findByText(EM_AVALIACAO)
    expect(screen.getByRole("button", { name: "Adicionar item em Forças" })).toBeDisabled()
  })

  it("as telas do financeiro também", async () => {
    await abrir(<FormularioTributos />, "/planos/p1/financeiro/tributos")
    await screen.findByText(EM_AVALIACAO)
    for (const campo of screen.queryAllByRole("textbox")) expect(campo).toHaveAttribute("readonly")
    for (const campo of screen.getAllByRole("combobox")) expect(campo).toBeDisabled()
  })

  it("Sugerir com IA não aparece", async () => {
    responderDocumento()
    await abrir(<FormularioFofa />, "/planos/p1/fofa")
    expect((await screen.findAllByRole("button", { name: /^Sugerir com IA/ })).length).toBeGreaterThan(0)
    responderDocumento(emAvaliacao)
    await voltarAAba()
    await screen.findByText(EM_AVALIACAO)
    expect(screen.queryByRole("button", { name: /^Sugerir com IA/ })).not.toBeInTheDocument()
  })

  it("outro plano da equipe segue editável", async () => {
    responderDocumento({ ...emAvaliacao, planoId: "p2" })
    await abrir(<FormularioCapa />)
    await waitFor(() => expect(pedidoDeDocumentos).toHaveBeenCalled())
    expect(empresa()).not.toHaveAttribute("readonly")
    expect(screen.queryByText(EM_AVALIACAO)).not.toBeInTheDocument()
  })

  it("se a situação não puder ser lida, a tela segue editável, e o servidor decide", async () => {
    pedidoDeDocumentos.mockImplementation(semRede)
    await abrir(<FormularioCapa />)
    expect(empresa()).not.toHaveAttribute("readonly")
  })
})

describe("envio de um colega durante a escrita", () => {
  async function escreverDuranteOEnvio(motivo = "documento_em_avaliacao") {
    const user = await abrir(<FormularioCapa />)
    servidor = { ler: () => lido(plano("Texto que o colega enviou"), 4), gravar: () => recusa(motivo) }
    responderDocumento({ ...emAvaliacao, situacao: motivo === "documento_aceito" ? "aceito" : "em-avaliacao" })
    await user.clear(empresa())
    await user.type(empresa(), "Meu texto")
    await user.tab()
    await screen.findByText(NAO_ENTROU, undefined, { timeout: 3000 })
    await waitFor(() => expect(empresa()).toHaveValue("Texto que o colega enviou"))
    return user
  }

  it("mostra o texto enviado e guarda o trecho à vista, que pode ser copiado", async () => {
    const user = await escreverDuranteOEnvio()
    const copiar = vi.spyOn(navigator.clipboard, "writeText")
    expect(empresa()).toHaveAttribute("readonly")
    expect(screen.getByText("Nome da empresa: Meu texto")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Copiar texto" }))
    expect(copiar).toHaveBeenCalledWith("Capa\nNome da empresa: Meu texto")
    expect(await screen.findByText("Texto copiado.")).toBeInTheDocument()
    expect(envios()).toHaveLength(1)
    expect(estado().dirty.has("capa")).toBe(true)
  })

  it("no documento aceito, o trecho também fica à vista", async () => {
    await escreverDuranteOEnvio("documento_aceito")
    expect(screen.getByText("Este documento foi aceito e fica só para leitura.")).toBeInTheDocument()
    expect(screen.getByText("Nome da empresa: Meu texto")).toBeInTheDocument()
  })

  it("quando a edição volta, a pessoa escolhe, e nada é gravado antes", async () => {
    const user = await escreverDuranteOEnvio()
    responderDocumento({ ...emAvaliacao, situacao: "ajustes", prazo: "2099-01-15" })
    await voltarAAba()
    expect(await screen.findByText("Este é o texto salvo. O seu continua guardado nesta aba.")).toBeInTheDocument()
    expect(screen.queryByText(NAO_ENTROU)).not.toBeInTheDocument()
    expect(empresa()).toHaveValue("Texto que o colega enviou")
    expect(envios()).toHaveLength(1)

    servidor.gravar = () => lido(plano("Meu texto"), 5)
    await user.click(screen.getByRole("button", { name: "Voltar ao meu" }))
    await user.click(screen.getByRole("button", { name: "Manter o meu" }))
    await waitFor(() => expect(estado().dirty.size).toBe(0))
    expect(envios()[1][1]?.headers).toMatchObject({ "plano-base": `${DOC}.4` })
  })

  it("o que ainda estava só no campo em foco também é guardado", async () => {
    const user = await abrir(<FormularioCapa />)
    servidor.ler = () => lido(plano("Texto que o colega enviou"), 4)
    await user.clear(empresa())
    await user.type(empresa(), "Ainda digitando")
    responderDocumento(emAvaliacao)
    await voltarAAba()
    expect(await screen.findByText("Nome da empresa: Ainda digitando", undefined, { timeout: 3000 })).toBeInTheDocument()
    expect(empresa()).toHaveValue("Texto que o colega enviou")
  })

  it("sem conseguir reler o plano, o trecho aparece e o texto continua na tela", async () => {
    const user = await abrir(<FormularioCapa />)
    servidor.ler = semRede
    pedidoDeDocumentos.mockImplementation(semRede)
    await user.clear(empresa())
    await user.type(empresa(), "Meu texto")
    await user.tab()
    expect(await screen.findByText(/Nome da empresa: Meu texto/, undefined, { timeout: 3000 })).toBeInTheDocument()
    expect(empresa()).toHaveValue("Meu texto")
    expect(empresa()).toHaveAttribute("readonly")
  })
})

describe("trecho que não entrou no envio", () => {
  it("traz só o que mudou, com o nome do campo", () => {
    const enviado = { resumoNegocio: "Igual", setor: "Comércio", itens: ["a"] }
    expect(trechoNaoEnviado({ resumoNegocio: "Igual", setor: "Serviços", itens: ["a", "b"] }, enviado)).toEqual(["Setor de atividade: Serviços", "Itens, item 2: b"])
  })

  it("o que foi apagado não gera linha", () => {
    expect(trechoNaoEnviado({ setor: "" }, { setor: "Comércio" })).toEqual([])
  })
})
