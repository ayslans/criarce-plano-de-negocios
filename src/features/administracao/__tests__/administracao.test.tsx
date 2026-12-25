import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import AdministracaoPage from "@/app/administracao/page"
import { AdministracaoDaApi } from "@/features/administracao/components/AdministracaoDaApi"
import type { Convite, SituacaoConvite } from "@/features/convite/enviados"
import { resposta } from "@/features/jornada/__tests__/api-falsa"
import { comToken, expirarSessao, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"

vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const BASE = "/api/administracao/convites"
const SEM_ENVIO = "O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso."
const LIMITE = "Este endereço recebeu um convite há pouco. Aguarde para enviar outro."
const NAO_SAIU = "O e-mail não saiu. Reenvie o convite."
const REDE = "Confira a conexão e tente novamente."

const convite = (id: string, situacao: SituacaoConvite, mudanca: Partial<Convite> = {}): Convite => ({
  id,
  email: `${id}@exemplo.com`,
  situacao,
  criadoEm: "2026-12-24T15:00:00Z",
  validoAte: "2026-12-31T15:00:00Z",
  encerradoEm: null,
  ...mudanca,
})

/** O que o servidor tem gravado; cada teste troca o que precisar. */
let servidor: { convites: Convite[]; emailConfigurado: boolean }
let aoEnviar: SituacaoConvite

async function atender(url: string, init?: RequestInit) {
  if (url === BASE && !init?.method) return resposta(200, structuredClone(servidor))
  if (url === BASE) {
    const { email } = JSON.parse(init!.body as string) as { email: string }
    const endereco = email.trim().toLowerCase()
    const aberto = servidor.convites.find((c) => c.email === endereco)
    if (aberto) return resposta(200, { ...Object.assign(aberto, { situacao: aoEnviar }) })
    const novo = convite("novo", aoEnviar, { email: endereco })
    servidor.convites.unshift(novo)
    return resposta(201, { ...novo })
  }
  const [, id, acao] = /^\/api\/administracao\/convites\/([^/]+)\/(reenviar|cancelar)$/.exec(url) ?? []
  const alvo = servidor.convites.find((c) => c.id === id)
  if (!alvo) throw new Error(`Pedido inesperado: ${url}`)
  Object.assign(alvo, acao === "cancelar" ? { situacao: "cancelado", encerradoEm: "2026-12-20T15:00:00Z" } : { situacao: aoEnviar, validoAte: "2027-01-05T15:00:00Z" })
  return resposta(200, { ...alvo })
}

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<ReturnType<typeof resposta>>>()
const postados = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => url)
const lidos = () => fetchMock.mock.calls.filter(([, init]) => !init?.method).length
const assign = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  await renovarToken()
  vi.stubGlobal("location", { ...window.location, assign: assign.mockReset() })
  fetchMock.mockReset().mockImplementation(atender)
  servidor = { convites: [], emailConfigurado: true }
  aoEnviar = "pendente"
})
afterEach(() => {
  vi.unstubAllGlobals()
  onlineManager.setOnline(true)
})

async function abrir(...convites: Convite[]) {
  servidor.convites = convites
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <AdministracaoDaApi />
    </QueryClientProvider>,
  )
  await screen.findByRole("heading", { level: 1, name: "Administração" })
}
const campo = () => screen.getByRole("textbox", { name: "E-mail do mentor" })
const botao = (name: string) => screen.getByRole("button", { name })
const linha = (texto: string) => screen.getByText(texto).closest("li")!
async function convidar(email: string) {
  await userEvent.type(campo(), email)
  await userEvent.click(botao("Convidar mentor"))
}

describe("leitura", () => {
  it("antes da resposta, mostra Carregando", async () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdministracaoDaApi />
      </QueryClientProvider>,
    )
    expect(screen.getByRole("status")).toHaveTextContent("Carregando")
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })

  it("falha não vira lista vazia, e Tentar novamente recupera", async () => {
    servidor.convites = [convite("eletronica", "pendente")]
    fetchMock.mockImplementation(async () => resposta(503))
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
        <AdministracaoDaApi />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar a administração.")
    expect(screen.queryByRole("heading", { name: "Mentores" })).not.toBeInTheDocument()
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Tentar novamente"))
    expect(await screen.findByText("eletronica@exemplo.com")).toBeInTheDocument()
  })

  it("a barra traz a etiqueta CriarCE e uma só opção, marcada", async () => {
    await abrir()
    expect(within(screen.getByRole("banner")).getByText("CriarCE")).toBeInTheDocument()
    const opcoes = within(screen.getByRole("navigation", { name: "Principal" })).getAllByRole("link")
    expect(opcoes).toHaveLength(1)
    expect(opcoes[0]).toHaveTextContent("Administração")
    expect(opcoes[0]).toHaveAttribute("href", "/administracao")
    expect(opcoes[0]).toHaveAttribute("aria-current", "page")
  })

  it("sem convites, não deixa títulos vazios", async () => {
    await abrir()
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["Administração", "Mentores"])
  })
})

describe("situações", () => {
  it.each([
    ["pendente", "Pendente", "Válido até 31 de dezembro de 2026", ["Reenviar", "Cancelar"]],
    ["nao-enviado", "Não enviado", NAO_SAIU, ["Reenviar", "Cancelar"]],
    ["vencido", "Vencido", "Valeu até 31 de dezembro de 2026", ["Reenviar"]],
    ["cancelado", "Cancelado", "Cancelado em 20 de dezembro de 2026", []],
    ["aceito", "Aceito", "Aceito em 20 de dezembro de 2026", []],
  ] as const)("%s aparece em texto, com as próprias ações", async (situacao, etiqueta, detalhe, acoes) => {
    const encerrado = situacao === "aceito" || situacao === "cancelado"
    await abrir(convite("a", situacao, { encerradoEm: encerrado ? "2026-12-20T15:00:00Z" : null }))
    const item = within(linha("a@exemplo.com"))
    expect(item.getByText(etiqueta)).toBeInTheDocument()
    expect(item.getByText(detalhe)).toBeInTheDocument()
    expect(item.queryAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(acoes.map((acao) => `${acao}: a@exemplo.com`))
  })

  it("com o e-mail apagado, a linha não tem ações", async () => {
    await abrir(convite("a", "vencido", { email: null }))
    expect(within(linha("E-mail apagado")).queryByRole("button")).not.toBeInTheDocument()
  })
})

describe("convidar", () => {
  it("envia, limpa o campo, mostra o convite e avisa", async () => {
    await abrir()
    await convidar("  Eletronica@Exemplo.com ")
    expect(await screen.findByText("eletronica@exemplo.com")).toBeInTheDocument()
    expect(campo()).toHaveValue("")
    expect(screen.getByText("Convite enviado.")).toHaveRole("status")
    expect(postados()).toEqual([BASE])
  })

  it.each(["", "sem-arroba", `${"a".repeat(250)}@exemplo.com`])("recusa %j na tela, sem pedido, com o foco no campo", async (email) => {
    await abrir()
    if (email) await userEvent.type(campo(), email)
    await userEvent.click(botao("Convidar mentor"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe um e-mail válido.")
    expect(campo()).toHaveAccessibleDescription("Informe um e-mail válido.")
    expect(campo()).toBeInvalid()
    expect(campo()).toHaveFocus()
    expect(postados()).toEqual([])
  })

  it("com falha de rede, mantém o e-mail e explica junto do campo; a nova tentativa envia", async () => {
    await abrir()
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    onlineManager.setOnline(false)
    await convidar("a@exemplo.com")
    expect(await screen.findByRole("alert")).toHaveTextContent(`Não foi possível enviar o convite. ${REDE}`)
    expect(campo()).toHaveAccessibleDescription(`Não foi possível enviar o convite. ${REDE}`)
    expect(campo()).toBeValid()
    expect(campo()).toHaveValue("a@exemplo.com")
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Convidar mentor"))
    expect(await screen.findByText("a@exemplo.com")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("mostra o texto da API no limite de envios e mantém o e-mail", async () => {
    await abrir()
    fetchMock.mockImplementation(async () => resposta(429, { erro: LIMITE }))
    await convidar("a@exemplo.com")
    expect(await screen.findByRole("alert")).toHaveTextContent(LIMITE)
    expect(campo()).toHaveValue("a@exemplo.com")
    expect(campo()).toBeValid()
  })

  it("se o e-mail não sair, o convite aparece como Não enviado e o endereço permanece", async () => {
    aoEnviar = "nao-enviado"
    await abrir()
    await convidar("a@exemplo.com")
    expect(await screen.findByRole("alert")).toHaveTextContent(NAO_SAIU)
    expect(campo()).toHaveValue("a@exemplo.com")
    expect(within(linha("a@exemplo.com")).getByText("Não enviado")).toBeInTheDocument()
    expect(screen.queryByText("Convite enviado.")).not.toBeInTheDocument()
  })

  it("com a sessão expirada, oferece a entrada em outra aba e mantém o e-mail", async () => {
    await abrir()
    expirarSessao()
    fetchMock.mockImplementation(async () => resposta(401))
    await convidar("a@exemplo.com")
    expect(within(await screen.findByRole("alert")).getByRole("link", { name: "Entrar em outra aba" })).toBeInTheDocument()
    expect(campo()).toHaveValue("a@exemplo.com")
    expect(campo()).toBeValid()
    expect(assign).not.toHaveBeenCalled()
  })

  it("sem e-mail configurado, avisa junto do campo e não envia, nem por Enter; cancelar continua", async () => {
    servidor.emailConfigurado = false
    await abrir(convite("a", "pendente"))
    expect(campo()).toHaveAccessibleDescription(SEM_ENVIO)
    expect(campo()).toHaveAttribute("readonly")
    expect(botao("Convidar mentor")).toHaveAttribute("aria-disabled", "true")
    expect(botao("Reenviar: a@exemplo.com")).toHaveAttribute("aria-disabled", "true")
    await userEvent.type(campo(), "b@exemplo.com{Enter}")
    expect(postados()).toEqual([])
    expect(botao("Cancelar: a@exemplo.com")).toBeEnabled()
  })
})

describe("reenviar", () => {
  it("renova o convite vencido, avisa e mantém o foco no botão", async () => {
    await abrir(convite("a", "vencido"), convite("b", "aceito"))
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    expect(await screen.findByText("Válido até 5 de janeiro de 2027")).toBeInTheDocument()
    expect(within(linha("a@exemplo.com")).getByText("Pendente")).toBeInTheDocument()
    expect(within(linha("a@exemplo.com")).getByRole("status")).toHaveTextContent("Convite enviado.")
    expect(botao("Reenviar: a@exemplo.com")).toHaveFocus()
    expect(postados()).toEqual([`${BASE}/a/reenviar`])
  })

  it("a recusa da API aparece na própria linha", async () => {
    await abrir(convite("a", "pendente"), convite("b", "pendente"))
    fetchMock.mockImplementation(async () => resposta(429, { erro: LIMITE }))
    await userEvent.click(botao("Reenviar: b@exemplo.com"))
    expect(await within(linha("b@exemplo.com")).findByRole("alert")).toHaveTextContent(LIMITE)
    expect(within(linha("a@exemplo.com")).queryByRole("alert")).not.toBeInTheDocument()
  })

  it("se o e-mail não sair, a linha diz isso uma vez só", async () => {
    aoEnviar = "nao-enviado"
    await abrir(convite("a", "vencido"))
    fetchMock.mockClear()
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    expect(await screen.findByRole("alert")).toHaveTextContent(NAO_SAIU)
    expect(lidos()).toBe(0)
    const item = within(linha("a@exemplo.com"))
    expect(item.getByText("Não enviado")).toBeInTheDocument()
    expect(item.getAllByText(NAO_SAIU)).toHaveLength(1)
    expect(item.queryByText("Convite enviado.")).not.toBeInTheDocument()
  })

  it("com falha de rede, explica na linha, sem reler a lista; a nova tentativa envia", async () => {
    await abrir(convite("a", "pendente"))
    fetchMock.mockClear().mockRejectedValue(new TypeError("Failed to fetch"))
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    expect(await within(linha("a@exemplo.com")).findByRole("alert")).toHaveTextContent(`Não foi possível concluir. ${REDE}`)
    expect(lidos()).toBe(0)
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    expect(await screen.findByText("Convite enviado.")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})

describe("recusa da API numa linha", () => {
  const ACEITO = "Este convite já foi aceito."
  // Aceito pela pessoa convidada depois da leitura da tela.
  const aceitar = () => {
    Object.assign(servidor.convites[0], { situacao: "aceito", encerradoEm: "2026-12-22T15:00:00Z" })
    fetchMock.mockImplementation(async (url, init) => (init?.method === "POST" ? resposta(409, { erro: ACEITO, motivo: "convite_aceito" }) : atender(url, init)))
  }

  it("ao reenviar, relê a lista, mantém o texto e leva o foco à linha, que perdeu os botões", async () => {
    await abrir(convite("a", "pendente"))
    aceitar()
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    const item = within(linha("a@exemplo.com"))
    expect(await item.findByText("Aceito em 22 de dezembro de 2026")).toBeInTheDocument()
    expect(item.getByRole("alert")).toHaveTextContent(ACEITO)
    expect(item.queryByRole("button")).not.toBeInTheDocument()
    await waitFor(() => expect(linha("a@exemplo.com")).toContainElement(document.activeElement as HTMLElement))
  })

  it("ao cancelar, relê a lista com a confirmação aberta, e Voltar leva o foco à linha", async () => {
    await abrir(convite("a", "pendente"))
    aceitar()
    await userEvent.click(botao("Cancelar: a@exemplo.com"))
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar convite" }))
    expect(await screen.findByText("Aceito em 22 de dezembro de 2026")).toBeInTheDocument()
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent(ACEITO)
    await userEvent.click(botao("Voltar"))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(linha("a@exemplo.com")).toContainElement(document.activeElement as HTMLElement))
  })

  it("ao cancelar, a confirmação só libera Voltar depois da releitura, e o foco não se perde", async () => {
    await abrir(convite("a", "pendente"))
    aceitar()
    const responder = fetchMock.getMockImplementation()!
    let reler = () => {}
    const espera = new Promise<void>((resolve) => (reler = resolve))
    fetchMock.mockImplementation(async (url, init) => {
      if (!init?.method) await espera
      return responder(url, init)
    })
    await userEvent.click(botao("Cancelar: a@exemplo.com"))
    const lidosAntes = lidos()
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar convite" }))
    await waitFor(() => expect(lidos()).toBe(lidosAntes + 1))
    await userEvent.click(botao("Voltar"))
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    reler()
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent(ACEITO)
    await userEvent.click(botao("Voltar"))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(linha("a@exemplo.com")).toContainElement(document.activeElement as HTMLElement))
  })
})

describe("um envio que dá certo retira o erro anterior do mesmo endereço", () => {
  const recusar = () => fetchMock.mockImplementation(async (url, init) => (init?.method === "POST" ? resposta(429, { erro: LIMITE }) : atender(url, init)))

  it("convidar de novo limpa o erro da linha, e só o dela", async () => {
    await abrir(convite("a", "pendente"), convite("b", "pendente"))
    recusar()
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    await userEvent.click(botao("Reenviar: b@exemplo.com"))
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2))
    fetchMock.mockImplementation(atender)
    await convidar(" A@Exemplo.com")
    await waitFor(() => expect(within(linha("a@exemplo.com")).queryByRole("alert")).not.toBeInTheDocument())
    expect(within(linha("b@exemplo.com")).getByRole("alert")).toHaveTextContent(LIMITE)
    // Uma recusa posterior volta a aparecer.
    recusar()
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    expect(await within(linha("a@exemplo.com")).findByRole("alert")).toHaveTextContent(LIMITE)
  })

  it("reenviar a linha limpa o aviso de que o e-mail não saiu, no formulário", async () => {
    aoEnviar = "nao-enviado"
    await abrir(convite("b", "pendente"))
    await convidar("A@exemplo.com")
    expect(await screen.findByRole("alert")).toHaveTextContent(NAO_SAIU)
    aoEnviar = "pendente"
    await userEvent.click(botao("Reenviar: b@exemplo.com"))
    await screen.findByText("Convite enviado.")
    expect(campo()).toHaveAccessibleDescription(NAO_SAIU)
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    await waitFor(() => expect(campo()).not.toHaveAccessibleDescription())
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("cancelar limpa o erro da linha", async () => {
    await abrir(convite("a", "pendente"))
    recusar()
    await userEvent.click(botao("Reenviar: a@exemplo.com"))
    await screen.findByRole("alert")
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Cancelar: a@exemplo.com"))
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar convite" }))
    expect(await screen.findByText("Cancelado em 20 de dezembro de 2026")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})

it("as regiões de aviso existem vazias, para o leitor de tela anunciar o que entrar nelas", async () => {
  await abrir(convite("a", "pendente"))
  const regioes = screen.getAllByRole("status")
  expect(regioes).toHaveLength(2)
  for (const regiao of regioes) {
    expect(regiao).toBeEmptyDOMElement()
    expect(regiao).not.toHaveClass("empty:hidden")
  }
})
describe("cancelar", () => {
  const pedir = async () => {
    await userEvent.click(botao("Cancelar: a@exemplo.com"))
    return screen.findByRole("dialog", { name: "Cancelar o convite de a@exemplo.com?" })
  }

  it("diz o efeito antes, com o foco na confirmação", async () => {
    await abrir(convite("a", "pendente"))
    const dialogo = await pedir()
    expect(dialogo).toHaveAccessibleDescription("O link enviado deixa de valer.")
    await waitFor(() => expect(dialogo).toHaveFocus())
    expect(postados()).toEqual([])
  })

  it.each([
    ["Voltar", () => userEvent.click(screen.getByRole("button", { name: "Voltar" }))],
    ["Esc", () => userEvent.keyboard("{Escape}")],
  ])("%s fecha sem cancelar e devolve o foco ao botão", async (_nome, sair) => {
    await abrir(convite("a", "pendente"))
    await pedir()
    await sair()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(botao("Cancelar: a@exemplo.com")).toHaveFocus())
    expect(postados()).toEqual([])
  })

  it("confirmada, cancela, e o foco vai para a linha, que perdeu os botões", async () => {
    await abrir(convite("a", "pendente"))
    await pedir()
    await userEvent.click(botao("Cancelar convite"))
    expect(await screen.findByText("Cancelado")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(within(linha("a@exemplo.com")).queryByRole("button")).not.toBeInTheDocument()
    await waitFor(() => expect(linha("a@exemplo.com")).toContainElement(document.activeElement as HTMLElement))
    expect(postados()).toEqual([`${BASE}/a/cancelar`])
  })

  it("em falha, explica na confirmação, que continua aberta", async () => {
    await abrir(convite("a", "pendente"))
    const dialogo = await pedir()
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    await userEvent.click(botao("Cancelar convite"))
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(`Não foi possível concluir. ${REDE}`)
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Cancelar convite"))
    expect(await screen.findByText("Cancelado")).toBeInTheDocument()
  })
})

describe("página", () => {
  it("no app com servidor, lê os convites da API", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdministracaoPage />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole("heading", { name: "Mentores" })).toBeInTheDocument()
  })

  it("no protótipo, explica e não faz pedidos", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    vi.resetModules()
    const { default: Layout } = await import("@/app/administracao/layout")
    const { default: Page } = await import("@/app/administracao/page")
    const { ComQuery } = await import("@/features/__tests__/com-query")
    render(
      <ComQuery>
        <Layout>
          <Page />
        </Layout>
      </ComQuery>,
    )
    expect(screen.getByText("Esta tela faz parte do app com servidor.")).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
    vi.unstubAllEnvs()
  })
})
