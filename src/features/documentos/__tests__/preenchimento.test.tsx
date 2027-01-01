import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BotaoSair } from "@/components/layout/BotaoSair"
import { Providers } from "@/components/providers"
import { PreenchimentoDaApi } from "@/features/documentos/components/PreenchimentoDaApi"
import { salvarTextos } from "@/features/documentos/salvar-textos"
import { SECOES } from "@/features/documentos/secoes"
import { ATRASO_AUTOSAVE_MS } from "@/features/plano/cliente-planos"
import { AvisoTextoNaoSalvo } from "@/features/plano/components/AvisoTextoNaoSalvo"
import { comToken, expirarSessao, responderDocumento, responderToken } from "@/lib/__tests__/com-token"
import { usePlanStore } from "@/stores/usePlanStore"
import { secaoEmEdicao, useTextosStore } from "@/stores/useTextosStore"

vi.mock("next/navigation", () => ({ usePathname: () => "/documentos/requisitos", useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }), ThemeProvider: ({ children }: { children: React.ReactNode }) => children }))

type Secoes = Record<string, string>
type Pedido = { campo: string; texto: string; base: string | null; chave: string; keepalive?: boolean }

const DOCUMENTO = "11111111-1111-4111-8111-111111111111"
const VAZIAS: Secoes = Object.fromEntries(SECOES.requisitos.map(({ campo }) => [campo, ""]))
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } })

/** As mesmas regras do servidor: comparação com a base, efeito único por chave e recusas. */
let versoes: Secoes[]
let feitos: Map<string, number>
let pedidos: Pedido[]
let recusa: string | undefined
let falhar: (() => Promise<never> | Response) | undefined
/** Grava e perde a resposta. */
let perder: boolean
let assistente: { disponivel: boolean; consentido: boolean }
const sugerir = vi.fn<(url: string, corpo: { secao: string; texto: string }) => Response>()

const aberto = (numero = versoes.length) => ({
  tipo: "requisitos",
  versao: numero > 0 ? `${DOCUMENTO}.${numero}` : null,
  atualizadoEm: null,
  secoes: versoes[numero - 1] ?? VAZIAS,
})
const lidaEm = (base: string | null, campo: string) => (base ? versoes[Number(base.split(".")[1]) - 1][campo] : "")
const doColega = (campo: string, texto: string) => versoes.push({ ...(versoes.at(-1) ?? VAZIAS), [campo]: texto })

async function servidor(url: string, init?: RequestInit) {
  if (url === "/api/assistente") return json(200, assistente)
  if (url.endsWith("/sugestoes")) return sugerir(url, JSON.parse(String(init!.body)))
  if (!init?.method) return json(200, aberto())
  if (init.method === "POST") return new Response(null, { status: 204 })
  const campo = url.split("/").at(-1)!
  const chave = (init.headers as Record<string, string>)["idempotency-key"]
  const { texto, base } = JSON.parse(String(init.body))
  pedidos.push({ campo, texto, base, chave, keepalive: init.keepalive })
  if (falhar) return falhar()
  if (feitos.has(chave)) return json(200, aberto(feitos.get(chave)))
  if (recusa) return json(409, { erro: "x", motivo: recusa })
  const gravada = versoes.at(-1)?.[campo] ?? ""
  if (gravada !== texto && gravada !== lidaEm(base, campo)) return json(409, { erro: "x", motivo: "secao_alterada" })
  if (gravada !== texto) doColega(campo, texto)
  feitos.set(chave, versoes.length)
  if (!perder) return json(200, aberto())
  perder = false
  throw new TypeError("Failed to fetch")
}

const assign = vi.fn()
let client: QueryClient

beforeEach(() => {
  versoes = []
  feitos = new Map()
  pedidos = []
  recusa = undefined
  falhar = undefined
  perder = false
  assistente = { disponivel: false, consentido: false }
  sugerir.mockReset().mockImplementation((_, { secao }) => json(200, { campos: [{ id: secao, valores: ["Proposta da IA"] }], fontes: [] }))
  assign.mockReset()
  client = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })
  vi.stubGlobal("fetch", comToken(servidor))
  vi.stubGlobal("location", { assign, hash: "", href: "http://localhost/documentos/requisitos" })
  responderToken(200)
  responderDocumento({ tipo: "requisitos", situacao: "em-preenchimento" })
  usePlanStore.setState(usePlanStore.getInitialState())
  useTextosStore.setState(useTextosStore.getInitialState())
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const comQuery = (tela: React.ReactNode) => <QueryClientProvider client={client}>{tela}</QueryClientProvider>
const campo = (titulo: string) => screen.getByRole<HTMLTextAreaElement>("textbox", { name: titulo })
const escrever = (titulo: string, texto: string) => fireEvent.change(campo(titulo), { target: { value: texto } })
const sair = (titulo: string) => act(async () => void fireEvent.blur(campo(titulo)))
const botao = (nome: string) => screen.getByRole("button", { name: nome })
const relerTela = () => act(() => client.refetchQueries({ queryKey: ["texto", "requisitos"] }))

async function abrir() {
  const tela = render(comQuery(<PreenchimentoDaApi tipo="requisitos" />))
  await screen.findByRole("textbox", { name: "Objetivos" })
  return tela
}

/** Escreve em Objetivos sobre um texto que o colega já mudou. */
async function emConflito() {
  doColega("objetivos", "Lido")
  await abrir()
  doColega("objetivos", "Do colega")
  escrever("Objetivos", "Meu")
  await sair("Objetivos")
  await screen.findByText(/Esta seção mudou em outra janela ou por um colega/)
}

it.each([
  ["nao-iniciado", true, false],
  ["em-preenchimento", true, true],
  ["ajustes", true, true],
  ["em-avaliacao", false, true],
  ["aceito", false, true],
])("em %s, no fim da tela, Enviar ao mentor: %s; Gerar PDF: %s", async (situacao, aberto, comPdf) => {
  responderDocumento({ tipo: "requisitos", situacao, prazo: null })
  await abrir()
  expect(screen.queryByRole("link", { name: "Enviar ao mentor" })?.getAttribute("href")).toBe(aberto ? "/documentos/requisitos/enviar" : undefined)
  expect(screen.queryByRole("link", { name: "Gerar PDF" })?.getAttribute("href")).toBe(comPdf ? "/documentos/requisitos/relatorio" : undefined)
})

describe("salvamento", () => {
  it("grava 800 ms depois da última tecla e mostra a situação", async () => {
    await abrir()
    expect(screen.getByText("O texto é salvo enquanto você escreve.")).toBeInTheDocument()
    vi.useFakeTimers()
    escrever("Objetivos", "Irri")
    act(() => vi.advanceTimersByTime(ATRASO_AUTOSAVE_MS - 1))
    escrever("Objetivos", "Irrigar")
    expect(screen.getByText("Alterações pendentes")).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(ATRASO_AUTOSAVE_MS - 1))
    expect(pedidos).toEqual([])
    act(() => vi.advanceTimersByTime(1))
    vi.useRealTimers()
    expect(await screen.findByText(/^Salvo há/)).toBeInTheDocument()
    expect(pedidos).toMatchObject([{ campo: "objetivos", texto: "Irrigar", base: null }])
  })

  it("resposta perdida: repete o envio com a mesma chave e só depois manda o texto novo, sem conflito", async () => {
    await abrir()
    perder = true
    escrever("Objetivos", "A")
    await sair("Objetivos")
    await screen.findByText("Não salvo")
    escrever("Objetivos", "B")
    await act(() => salvarTextos(client))

    expect(pedidos.map(({ texto }) => texto)).toEqual(["A", "A", "B"])
    expect(pedidos[1].chave).toBe(pedidos[0].chave)
    expect(pedidos[2].chave).not.toBe(pedidos[0].chave)
    expect(pedidos[2].base).toBe(`${DOCUMENTO}.1`)
    expect(versoes.map(({ objetivos }) => objetivos)).toEqual(["A", "B"])
    expect(screen.getByText(/^Salvo há/)).toBeInTheDocument()
  })

  it("o texto escrito durante o envio espera a resposta dele", async () => {
    await abrir()
    let responder = () => {}
    falhar = () => new Promise<never>((_, rejeitar) => (responder = () => rejeitar(new TypeError("Failed to fetch"))))
    escrever("Objetivos", "A")
    await sair("Objetivos")
    escrever("Objetivos", "B")
    await sair("Objetivos")
    expect(pedidos).toHaveLength(1)
    falhar = undefined
    await act(async () => responder())
    await act(() => salvarTextos(client))
    expect(pedidos.map(({ texto }) => texto)).toEqual(["A", "A", "B"])
  })

  it("texto colado acima do limite continua no campo, com o aviso e sem pedido; dentro dele, grava", async () => {
    await abrir()
    escrever("Objetivos", "a".repeat(12_000))
    await sair("Objetivos")
    expect(campo("Objetivos").value).toHaveLength(12_000)
    expect(campo("Objetivos")).toHaveAccessibleDescription(/Use até 10\.000 caracteres nesta seção\. Agora são 12\.000\./)
    expect(campo("Objetivos")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByText("Não salvo")).toBeInTheDocument()
    expect(pedidos).toEqual([])
    escrever("Objetivos", "a".repeat(10_000))
    await sair("Objetivos")
    await screen.findByText(/^Salvo há/)
    expect(versoes.at(-1)!.objetivos).toHaveLength(10_000)
  })

  it.each([
    ["ao ocultar a aba", () => fireEvent(document, new Event("visibilitychange"))],
    ["ao fechar a aba", () => fireEvent(window, new Event("beforeunload", { cancelable: true }))],
  ])("%s, manda o que falta com keepalive", async (_caso, acontecer) => {
    await abrir()
    escrever("Objetivos", "A")
    const visibilidade = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    await act(async () => void acontecer())
    visibilidade.mockRestore()
    expect(pedidos).toMatchObject([{ texto: "A", keepalive: true }])
  })

  it("ao deixar a tela, manda o que falta", async () => {
    const { unmount } = await abrir()
    escrever("Objetivos", "A")
    unmount()
    await waitFor(() => expect(versoes.at(-1)?.objetivos).toBe("A"))
  })
})

describe("sem perder texto", () => {
  it("falha de rede mantém o texto, e voltar à aba tenta de novo", async () => {
    await abrir()
    falhar = () => Promise.reject(new TypeError("Failed to fetch"))
    escrever("Objetivos", "A")
    await sair("Objetivos")
    expect(await screen.findByText("Não salvo")).toBeInTheDocument()
    expect(campo("Objetivos")).toHaveValue("A")
    falhar = undefined
    await act(async () => void fireEvent(document, new Event("visibilitychange")))
    await waitFor(() => expect(versoes.at(-1)?.objetivos).toBe("A"))
  })

  it("a seção que falhou é reenviada quando outra é salva", async () => {
    await abrir()
    falhar = () => Promise.reject(new TypeError("Failed to fetch"))
    escrever("Objetivos", "A")
    await sair("Objetivos")
    await screen.findByText("Não salvo")
    falhar = undefined
    escrever("Requisitos", "B")
    await sair("Requisitos")
    await waitFor(() => expect(versoes.at(-1)).toMatchObject({ objetivos: "A", requisitos: "B" }))
    expect(await screen.findByText(/^Salvo há/)).toBeInTheDocument()
  })

  it("sessão expirada mantém o texto, avisa e não navega", async () => {
    await abrir()
    falhar = () => json(401, {})
    expirarSessao()
    escrever("Objetivos", "A")
    await sair("Objetivos")
    expect(await screen.findByText(/Sua sessão expirou, e há texto que ainda não foi salvo/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Entrar em outra aba" })).toHaveAttribute("target", "_blank")
    expect(campo("Objetivos")).toHaveValue("A")
    expect(assign).not.toHaveBeenCalled()
  })

  it("fechar a aba com texto não salvo pede confirmação; com tudo salvo, não", async () => {
    render(<Providers>{comQuery(<PreenchimentoDaApi tipo="requisitos" />)}</Providers>)
    await screen.findByRole("textbox", { name: "Objetivos" })
    const fechar = async () => {
      const evento = new Event("beforeunload", { cancelable: true })
      await act(async () => void window.dispatchEvent(evento))
      return evento.defaultPrevented
    }
    expect(await fechar()).toBe(false)
    falhar = () => Promise.reject(new TypeError("Failed to fetch"))
    escrever("Objetivos", "A")
    expect(await fechar()).toBe(true)
  })

  it("Sair grava antes; se falhar, diz o nome do documento", async () => {
    await abrir()
    render(comQuery(<BotaoSair />))
    falhar = () => Promise.reject(new TypeError("Failed to fetch"))
    escrever("Objetivos", "A")
    await userEvent.click(screen.getAllByRole("button", { name: "Sair" }).at(-1)!)
    expect(await screen.findByText(/Não foi possível salvar suas alterações em Documento de Requisitos/)).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()
    falhar = undefined
    await userEvent.click(screen.getAllByRole("button", { name: "Sair" }).at(-1)!)
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"))
    expect(versoes.at(-1)?.objetivos).toBe("A")
  })

  it("em Meus documentos, o texto não salvo aparece com o link do documento", async () => {
    const { unmount } = await abrir()
    falhar = () => Promise.reject(new TypeError("Failed to fetch"))
    escrever("Objetivos", "A")
    unmount()
    render(<AvisoTextoNaoSalvo />)
    expect(await screen.findByText("Documento de Requisitos tem texto que ainda não foi salvo.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Abrir o documento" })).toHaveAttribute("href", "/documentos/requisitos")
  })
})

describe("texto de um colega", () => {
  it("a releitura só entra nas seções salvas e sem foco, e a do foco entra ao sair dela", async () => {
    await abrir()
    act(() => campo("Entregas").focus())
    falhar = () => Promise.reject(new TypeError("Failed to fetch"))
    escrever("Objetivos", "Meu")
    for (const nome of ["objetivos", "requisitos", "entregas"]) doColega(nome, "Do colega")
    await relerTela()
    await waitFor(() => expect(campo("Requisitos")).toHaveValue("Do colega"))
    expect(campo("Entregas")).toHaveValue("")
    expect(campo("Objetivos")).toHaveValue("Meu")
    await act(async () => campo("Entregas").blur())
    expect(campo("Entregas")).toHaveValue("Do colega")
    expect(campo("Objetivos")).toHaveValue("Meu")
  })

  it("uma leitura pedida antes da gravação não desfaz o que foi salvo", async () => {
    doColega("objetivos", "Antigo")
    await abrir()
    const antiga = aberto()
    escrever("Objetivos", "Novo")
    await sair("Objetivos")
    await screen.findByText(/^Salvo há/)
    // O Query avisa a tela em um timer.
    await act(async () => {
      client.setQueryData(["texto", "requisitos"], { ...antiga })
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(campo("Objetivos")).toHaveValue("Novo")
  })

  it("a resposta repetida de uma gravação antiga leva à tela a leitura mais nova que já chegou", async () => {
    await abrir()
    perder = true
    escrever("Objetivos", "A")
    await sair("Objetivos")
    await screen.findByText("Não salvo")
    doColega("objetivos", "Do colega")
    await relerTela()
    expect(campo("Objetivos")).toHaveValue("A")
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 1000 })
    await act(() => salvarTextos(client))
    await waitFor(() => expect(campo("Objetivos")).toHaveValue("Do colega"))
  })

  it("ver o do colega, voltar ao meu e usar o do colega", async () => {
    await emConflito()
    expect(screen.getByText("Não salvo, escolha o texto")).toBeInTheDocument()
    expect(campo("Objetivos")).toHaveAccessibleDescription(/Faça a escolha no aviso do topo/)
    await userEvent.click(botao("Ver o texto do colega"))
    expect(campo("Objetivos")).toHaveValue("Do colega")
    expect(campo("Objetivos")).toHaveAttribute("readonly")
    await userEvent.click(botao("Voltar ao meu"))
    expect(campo("Objetivos")).toHaveValue("Meu")
    await userEvent.click(botao("Ver o texto do colega"))
    await userEvent.click(botao("Usar este texto"))
    expect(campo("Objetivos")).toHaveValue("Do colega")
    expect(campo("Objetivos")).not.toHaveAttribute("readonly")
    expect(campo("Objetivos")).toHaveFocus()
    expect(versoes.at(-1)!.objetivos).toBe("Do colega")
  })

  it("manter o meu grava sobre a versão que acabou de ler", async () => {
    await emConflito()
    await userEvent.click(botao("Manter o meu"))
    await waitFor(() => expect(versoes.at(-1)!.objetivos).toBe("Meu"))
    expect(await screen.findByText(/^Salvo há/)).toBeInTheDocument()
    expect(screen.queryByText(/Esta seção mudou/)).not.toBeInTheDocument()
  })

  it("se a leitura do outro texto falhar, o conflito e o texto continuam", async () => {
    await emConflito()
    vi.stubGlobal("fetch", comToken(async () => Promise.reject(new TypeError("Failed to fetch"))))
    await userEvent.click(botao("Manter o meu"))
    expect(await screen.findByText(/Não foi possível ler o texto salvo/)).toBeInTheDocument()
    expect(campo("Objetivos")).toHaveValue("Meu")
  })

  it("com o texto em conflito, nada é gravado sozinho", async () => {
    await emConflito()
    const antes = pedidos.length
    escrever("Objetivos", "Meu, maior")
    await sair("Objetivos")
    await expect(salvarTextos(client)).rejects.toThrow()
    expect(pedidos).toHaveLength(antes)
    // Salvar outra seção também não repete a que espera a escolha.
    escrever("Entregas", "C")
    await sair("Entregas")
    await waitFor(() => expect(versoes.at(-1)!.entregas).toBe("C"))
    expect(pedidos).toHaveLength(antes + 1)
  })

  it.each([
    ["fora_da_equipe", /Você não participa mais desta equipe/],
    ["outro_documento", /Este documento mudou de lugar/],
  ])("%s: o texto fica para copiar, com o link de cada seção", async (motivo, aviso) => {
    await abrir()
    recusa = motivo
    escrever("Objetivos", "Meu")
    await sair("Objetivos")
    const quadro = (await screen.findByText(aviso)).closest("div.rounded-card") as HTMLElement
    expect(within(quadro).getByRole("link", { name: "Objetivos" })).toHaveAttribute("href", "#objetivos")
    expect(within(quadro).getByRole("link", { name: "Ver meus documentos" })).toBeInTheDocument()
    expect(campo("Objetivos")).toHaveValue("Meu")
  })
})

describe("pausa", () => {
  it("em avaliação, os campos ficam só para leitura, sem dica nem situação do salvamento", async () => {
    responderDocumento({ tipo: "requisitos", situacao: "em-avaliacao" })
    doColega("objetivos", "Enviado")
    await abrir()
    expect(campo("Objetivos")).toHaveAttribute("readonly")
    expect(campo("Objetivos")).toHaveValue("Enviado")
    expect(screen.getByText("Este documento está em avaliação. A edição volta quando o parecer chegar.")).toBeInTheDocument()
    expect(screen.queryByText("Ivo Criativo")).not.toBeInTheDocument()
  })

  it("em avaliação, abre mesmo se a releitura chegar igual e no mesmo milissegundo", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    responderDocumento({ tipo: "requisitos", situacao: "em-avaliacao" })
    doColega("objetivos", "Enviado")
    await abrir()
    expect(campo("Objetivos")).toHaveValue("Enviado")
  })

  it("o que não entrou no envio fica à parte para copiar e vira uma escolha quando a edição volta", async () => {
    doColega("objetivos", "Enviado")
    await abrir()
    recusa = "documento_em_avaliacao"
    responderDocumento({ tipo: "requisitos", situacao: "em-avaliacao" })
    escrever("Objetivos", "Tarde demais")
    await sair("Objetivos")
    expect(await screen.findByText("O que você escreveu e não entrou no envio")).toBeInTheDocument()
    await waitFor(() => expect(campo("Objetivos")).toHaveValue("Enviado"))
    expect(campo("Objetivos")).toHaveAttribute("readonly")
    expect(screen.getByText("Tarde demais")).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(botao("Copiar texto"))
    expect(await navigator.clipboard.readText()).toBe("Objetivos\nTarde demais")

    recusa = undefined
    responderDocumento({ tipo: "requisitos", situacao: "ajustes", prazo: "2099-01-15" })
    await act(() => client.refetchQueries({ queryKey: ["documentos"] }))
    await user.click(await screen.findByRole("button", { name: "Voltar ao meu" }))
    expect(campo("Objetivos")).toHaveValue("Tarde demais")
    expect(screen.getByRole("link", { name: "Ver parecer" })).toHaveAttribute("href", "/documentos/requisitos/parecer")
    expect(secaoEmEdicao("requisitos", "objetivos")?.conflito).toEqual({ motivo: "secao_alterada" })
  })
})

describe("sugestão da IA", () => {
  const pedir = async (titulo: string) => {
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: `Sugerir com IA: ${titulo}` }))
    return { user, dialogo: within(await screen.findByRole("dialog")) }
  }
  beforeEach(() => void (assistente = { disponivel: true, consentido: true }))

  it("envia só a seção, e a proposta aplicada entra no campo e é salva", async () => {
    doColega("entregas", "Outra seção")
    await abrir()
    const { user, dialogo } = await pedir("Objetivos")
    expect(await dialogo.findByRole("checkbox", { name: "Objetivos" })).toBeChecked()
    expect(sugerir.mock.calls).toEqual([["/api/documentos/requisitos/sugestoes", { secao: "objetivos", texto: "" }]])
    await user.click(dialogo.getByRole("button", { name: "Aplicar selecionadas" }))
    expect(campo("Objetivos")).toHaveValue("Proposta da IA")
    await waitFor(() => expect(versoes.at(-1)!.objetivos).toBe("Proposta da IA"))
  })

  it("um texto de 9.000 caracteres vai inteiro, e a proposta que o substitui fica desmarcada, com ele à vista", async () => {
    const texto = "a".repeat(9_000)
    doColega("objetivos", texto)
    await abrir()
    const { user, dialogo } = await pedir("Objetivos")
    expect(await dialogo.findByRole("checkbox", { name: "Objetivos" })).not.toBeChecked()
    expect(sugerir.mock.calls[0][1].texto).toBe(texto)
    expect(dialogo.getByText(/Texto atual, que será substituído/).parentElement).toHaveTextContent(texto)
    await user.click(dialogo.getByRole("button", { name: "Fechar" }))
    expect(campo("Objetivos")).toHaveValue(texto)
    expect(pedidos).toEqual([])
  })

  it("o texto que um colega salvou com o diálogo aberto não é substituído sem escolha", async () => {
    doColega("objetivos", "Lido")
    await abrir()
    const { user, dialogo } = await pedir("Objetivos")
    await user.click(await dialogo.findByRole("checkbox", { name: "Objetivos" }))
    doColega("objetivos", "Do colega")
    await relerTela()
    await user.click(dialogo.getByRole("button", { name: "Aplicar selecionadas" }))
    expect(await screen.findByText(/Esta seção mudou em outra janela ou por um colega/)).toBeInTheDocument()
    expect(versoes.at(-1)!.objetivos).toBe("Do colega")
  })

  it.each([422, 429, 502])("a falha %i mostra a mensagem e mantém o texto", async (status) => {
    doColega("objetivos", "Meu")
    sugerir.mockImplementation(() => json(status, { erro: `Motivo ${status}.` }))
    await abrir()
    const { user, dialogo } = await pedir("Objetivos")
    expect(await dialogo.findByRole("alert")).toHaveTextContent(`Motivo ${status}.`)
    await user.click(dialogo.getByRole("button", { name: "Fechar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(campo("Objetivos")).toHaveValue("Meu")
  })

  it("só em Tarefas e Aprovação, o diálogo prefere funções a nomes", async () => {
    await abrir()
    const { user, dialogo } = await pedir("Tarefas")
    expect(dialogo.getByText("Prefira funções a nomes de pessoas.")).toBeInTheDocument()
    await user.click(dialogo.getByRole("button", { name: "Fechar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect((await pedir("Entregas")).dialogo.queryByText("Prefira funções a nomes de pessoas.")).toBeNull()
  })

  it("com a IA, a dica a indica; na pausa, não há botão", async () => {
    const { unmount } = await abrir()
    expect(await screen.findByText(/Se preferir, peça uma sugestão da IA e revise antes de aplicar\.$/)).toBeInTheDocument()
    unmount()
    responderDocumento({ tipo: "requisitos", situacao: "em-avaliacao" })
    await act(() => client.refetchQueries({ queryKey: ["documentos"] }))
    await abrir()
    expect(screen.queryByRole("button", { name: /Sugerir com IA/ })).not.toBeInTheDocument()
  })
})

describe("dica do Ivo", () => {
  const dica = () => screen.queryByText("Ivo Criativo")?.closest("section")?.id

  it("fica na primeira seção sem resposta, uma por tela, e só muda quando a pessoa sai do campo", async () => {
    await abrir()
    expect(screen.getAllByText("Ivo Criativo")).toHaveLength(1)
    expect(dica()).toBe("objetivos")
    expect(screen.getByText(`${SECOES.requisitos[0].orientacao.finalidade} O ícone (i) traz um exemplo.`)).toBeInTheDocument()
    act(() => campo("Objetivos").focus())
    escrever("Objetivos", "A")
    expect(dica()).toBe("objetivos")
    await act(async () => campo("Objetivos").blur())
    // A troca sai em um timer, em useSemDeslocar.
    await waitFor(() => expect(dica()).toBe("requisitos"))
  })

  it("com tudo respondido, não aparece", async () => {
    versoes = [Object.fromEntries(Object.keys(VAZIAS).map((nome) => [nome, "x"]))]
    await abrir()
    expect(dica()).toBeUndefined()
  })
})
