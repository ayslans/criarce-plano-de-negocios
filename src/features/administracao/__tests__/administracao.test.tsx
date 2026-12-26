import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import AdministracaoPage from "@/app/administracao/page"
import { AdministracaoDaApi } from "@/features/administracao/components/AdministracaoDaApi"
import type { Mentor, Startup } from "@/features/administracao/tipos"
import type { Convite, SituacaoConvite } from "@/features/convite/enviados"
import { resposta } from "@/features/jornada/__tests__/api-falsa"
import { comToken, expirarSessao, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"

vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const BASE = "/api/administracao/convites"
const MENTORES = "/api/administracao/mentores"
const STARTUPS = "/api/administracao/startups"
const VINCULOS = "/api/administracao/vinculos"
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
let servidor: { convites: Convite[]; emailConfigurado: boolean; mentores: Mentor[]; startups: Startup[] }
let aoEnviar: SituacaoConvite

function atenderVinculos(url: string, init?: RequestInit) {
  const { mentores, startups } = servidor
  const [, equipeId, numero, acao] = /^\/api\/administracao\/startups\/([^/]+)\/fases\/(\d+)\/(concluir|desfazer)$/.exec(url) ?? []
  if (equipeId) {
    const fase = startups.find((s) => s.id === equipeId)!.fases.find((f) => f.numero === Number(numero))!
    Object.assign(fase, acao === "concluir" ? { concluidaEm: "2027-01-06T15:00:00Z", por: "Rafael Nunes" } : { concluidaEm: null, por: null })
    return resposta(204)
  }
  if (url === VINCULOS) {
    const { mentorId, equipeId } = JSON.parse(init!.body as string) as { mentorId: string; equipeId: string }
    const { id, nome } = mentores.find((m) => m.id === mentorId)!
    Object.assign(startups.find((s) => s.id === equipeId)!, { mentor: { id, nome }, vinculoId: `v-${equipeId}` })
    return resposta(201, { id: `v-${equipeId}` })
  }
  const [, area, id] = /^\/api\/administracao\/(mentores|vinculos)\/([^/]+)\/encerrar$/.exec(url) ?? []
  if (!area) return undefined
  for (const s of startups) if (area === "vinculos" ? s.vinculoId === id : s.mentor?.id === id) Object.assign(s, { mentor: null, vinculoId: null })
  const mentor = mentores.find((m) => m.id === id)
  if (mentor) Object.assign(mentor, { ativo: false })
  for (const c of servidor.convites) if (mentor && c.email === mentor.email) Object.assign(c, { situacao: "cancelado", encerradoEm: "2026-12-25T15:00:00Z" })
  return resposta(204)
}

async function atender(url: string, init?: RequestInit) {
  if (!init?.method) {
    const { convites, emailConfigurado, mentores, startups } = structuredClone(servidor)
    const contagem = (id: string) => startups.filter((s) => s.mentor?.id === id).length
    if (url === BASE) return resposta(200, { convites, emailConfigurado })
    if (url === MENTORES) return resposta(200, { mentores: mentores.map((m) => ({ ...m, startups: contagem(m.id) })) })
    if (url === STARTUPS) return resposta(200, { startups })
  }
  const deVinculos = atenderVinculos(url, init)
  if (deVinculos) return deVinculos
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
const lidos = () => fetchMock.mock.calls.filter(([url, init]) => url === BASE && !init?.method).length
const assign = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  await renovarToken()
  vi.stubGlobal("location", { ...window.location, assign: assign.mockReset() })
  fetchMock.mockReset().mockImplementation(atender)
  servidor = { convites: [], emailConfigurado: true, mentores: [], startups: [] }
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
    // Ao abrir a página, a falha não move o foco.
    expect(document.body).toHaveFocus()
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
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["Administração", "Mentores", "Startups"])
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

const mentora = (id: string, nome: string, mudanca: Partial<Mentor> = {}): Mentor => ({ id, nome, email: `${id}@exemplo.com`, ativo: true, startups: 0, ...mudanca })
/** As que o CriarCE registra. As fases 2 e 5 vêm do aceite de um documento. */
const ABERTAS = [1, 3, 4, 6, 7, 8, 9, 10, 11].map((numero) => ({ numero, concluidaEm: null, por: null }))
const startup = (id: string, nome: string, mudanca: Partial<Startup> = {}): Startup => ({ id, nome, pessoas: 1, mentor: null, vinculoId: null, fases: ABERTAS, ...mudanca })
const HELENA = mentora("helena", "Helena Prado")
const IGOR = mentora("igor", "Igor Lemos")
const acompanhada = (mudanca: Partial<Startup> = {}) => startup("mare", "Maré Clara", { pessoas: 2, mentor: { id: "helena", nome: "Helena Prado" }, vinculoId: "v-mare", ...mudanca })
const ACESSO_HELENA = "Encerrar acesso: Helena Prado, helena@exemplo.com"
const LEITURA_FALHOU = "Não foi possível carregar a administração."
const SEM_PESSOA = "Escolha um mentor."
const JA_TEM = "Esta startup já tem mentor. Encerre o vínculo atual antes de criar outro."
const DESFEITA = "Esta equipe foi desfeita."

async function abrirCom(mentores: Mentor[], startups: Startup[], ...convites: Convite[]) {
  Object.assign(servidor, { mentores: structuredClone(mentores), startups: structuredClone(startups) })
  await abrir(...convites)
}
const escolha = (nome: string) => screen.getByRole("combobox", { name: `Mentor da ${nome}` })
const naLinha = (texto: string) => waitFor(() => expect(linha(texto)).toContainElement(document.activeElement as HTMLElement))
/** Recusa as gravações depois de mudar o que outra pessoa mudou no servidor. */
const recusarVinculo = (status: number, corpo: object, mudar: () => void = () => {}) => {
  mudar()
  fetchMock.mockImplementation(async (url, init) => (init?.method === "POST" ? resposta(status, corpo) : atender(url, init)))
}
/** Leituras com a demora da rede, para a tela desenhar cada passo. `falha` diz se a leitura da vez cai. */
const lerDevagar = (falha: (url: string) => boolean) =>
  fetchMock.mockImplementation(async (url, init) => {
    if (init?.method === "POST") return atender(url, init)
    await new Promise((resolve) => setTimeout(resolve, 20))
    return falha(url) ? resposta(503) : atender(url, init)
  })
/** Só com o teclado: abre a confirmação pelo botão e a confirma. */
async function confirmarPorTeclado(abre: string, titulo: string, acao: string) {
  botao(abre).focus()
  await userEvent.keyboard("{Enter}")
  const dialogo = await screen.findByRole("dialog", { name: titulo })
  await waitFor(() => expect(dialogo).toHaveFocus())
  await userEvent.tab()
  expect(botao(acao)).toHaveFocus()
  return dialogo
}

describe("mentores", () => {
  it("mostra quem acompanha quantas, e quem teve o acesso encerrado fica sem ações", async () => {
    const encerrada = mentora("lia", "Lia Reis", { ativo: false })
    await abrirCom([HELENA, IGOR, encerrada], [acompanhada(), acompanhada({ id: "duna", nome: "Duna Azul", vinculoId: "v-duna" }), acompanhada({ id: "horta", nome: "Horta Viva", mentor: { id: "igor", nome: "Igor Lemos" }, vinculoId: "v-horta" })])
    expect(within(linha("Helena Prado")).getByText("helena@exemplo.com, acompanha 2 startups")).toBeInTheDocument()
    expect(within(linha("Igor Lemos")).getByText("igor@exemplo.com, acompanha 1 startup")).toBeInTheDocument()
    expect(within(linha("Lia Reis")).getByText("Acesso encerrado")).toBeInTheDocument()
    expect(within(linha("Lia Reis")).queryByRole("button")).not.toBeInTheDocument()
    expect(within(linha("Helena Prado")).queryByText("Acesso encerrado")).not.toBeInTheDocument()
  })

  it("encerra o acesso com confirmação por teclado, relê tudo e leva o foco à linha", async () => {
    await abrirCom([HELENA, IGOR], [acompanhada()], convite("helena", "pendente"))
    recusarVinculo(429, { erro: LIMITE })
    await userEvent.click(botao("Reenviar: helena@exemplo.com"))
    await screen.findByRole("alert")
    fetchMock.mockImplementation(atender)
    const dialogo = await confirmarPorTeclado(ACESSO_HELENA, "Encerrar o acesso de Helena Prado, helena@exemplo.com?", "Encerrar acesso")
    expect(dialogo).toHaveAccessibleDescription("As sessões e os vínculos terminam agora. Os registros permanecem.")
    await userEvent.keyboard("{Enter}")
    expect(await screen.findByText("Acesso encerrado")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await naLinha("Helena Prado")
    expect(postados().at(-1)).toBe(`${MENTORES}/helena/encerrar`)
    // A startup volta a escolher, sem ela, e o convite dela aparece cancelado, sem o erro anterior.
    expect(within(escolha("Maré Clara")).getAllByRole("option").map((o) => o.textContent)).toEqual(["Escolha um mentor", "Igor Lemos, igor@exemplo.com"])
    expect(within(linha("Cancelado em 25 de dezembro de 2026")).getByText("helena@exemplo.com")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("a lista tem nome próprio, e mentores de mesmo nome se distinguem pelo e-mail", async () => {
    await abrirCom([HELENA, mentora("helena2", "Helena Prado")], [])
    expect(screen.getByRole("heading", { level: 3, name: "Contas de mentor" })).toBeInTheDocument()
    await userEvent.click(botao("Encerrar acesso: Helena Prado, helena2@exemplo.com"))
    await screen.findByRole("dialog", { name: "Encerrar o acesso de Helena Prado, helena2@exemplo.com?" })
    await userEvent.click(botao("Encerrar acesso"))
    await waitFor(() => expect(postados()).toEqual([`${MENTORES}/helena2/encerrar`]))
  })

  it("e-mail trocado durante o encerramento: explica na confirmação, sem repetir sozinha", async () => {
    await abrirCom([HELENA], [])
    const texto = "O e-mail desta conta acabou de mudar. Tente novamente."
    recusarVinculo(409, { erro: texto, motivo: "email_mudou" }, () => (servidor.mentores[0].email = "helena.prado@exemplo.com"))
    await userEvent.click(botao(ACESSO_HELENA))
    await userEvent.click(await screen.findByRole("button", { name: "Encerrar acesso" }))
    const dialogo = await screen.findByRole("dialog", { name: "Encerrar o acesso de Helena Prado, helena.prado@exemplo.com?" })
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(texto)
    expect(postados()).toEqual([`${MENTORES}/helena/encerrar`])
  })

  it("Esc fecha sem encerrar e devolve o foco; a falha fica na confirmação", async () => {
    await abrirCom([HELENA], [])
    await confirmarPorTeclado(ACESSO_HELENA, "Encerrar o acesso de Helena Prado, helena@exemplo.com?", "Encerrar acesso")
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(botao(ACESSO_HELENA)).toHaveFocus())
    expect(postados()).toEqual([])
    const dialogo = await confirmarPorTeclado(ACESSO_HELENA, "Encerrar o acesso de Helena Prado, helena@exemplo.com?", "Encerrar acesso")
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    await userEvent.keyboard("{Enter}")
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(`Não foi possível concluir. ${REDE}`)
  })
})

describe("startups", () => {
  it("explica quando uma startup aparece, com e sem startups na lista", async () => {
    await abrir()
    expect(screen.getByText("Uma startup aparece aqui depois de criar a equipe.")).toBeInTheDocument()
  })

  it("mostra pessoas e mentor, e a escolha só traz quem tem acesso, com nome e e-mail", async () => {
    const xara = mentora("helena2", "Helena Prado")
    await abrirCom([HELENA, xara, mentora("lia", "Lia Reis", { ativo: false })], [startup("horta", "Horta Viva"), acompanhada()])
    expect(screen.getByText("Uma startup aparece aqui depois de criar a equipe.")).toBeInTheDocument()
    expect(within(linha("Horta Viva")).getByText("1 pessoa, sem mentor")).toBeInTheDocument()
    expect(within(linha("Maré Clara")).getByText("2 pessoas, com mentoria de Helena Prado, helena@exemplo.com")).toBeInTheDocument()
    expect(within(linha("Maré Clara")).queryByRole("combobox")).not.toBeInTheDocument()
    const opcoes = within(escolha("Horta Viva")).getAllByRole("option")
    expect(opcoes.map((o) => o.textContent)).toEqual(["Escolha um mentor", "Helena Prado, helena@exemplo.com", "Helena Prado, helena2@exemplo.com"])
  })

  it("sem mentor com acesso, orienta no lugar da escolha", async () => {
    await abrirCom([mentora("lia", "Lia Reis", { ativo: false })], [startup("horta", "Horta Viva")])
    expect(within(linha("Horta Viva")).getByText("Convide um mentor para definir quem acompanha.")).toBeInTheDocument()
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Vincular mentor: Horta Viva" })).not.toBeInTheDocument()
  })

  it("vincula uma vez, mostra o mentor e leva o foco à linha, que perdeu a escolha", async () => {
    await abrirCom([HELENA, IGOR], [startup("horta", "Horta Viva"), startup("mare", "Maré Clara")])
    await userEvent.selectOptions(escolha("Horta Viva"), "igor")
    await userEvent.dblClick(botao("Vincular mentor: Horta Viva"))
    expect(await screen.findByText("1 pessoa, com mentoria de Igor Lemos, igor@exemplo.com")).toBeInTheDocument()
    await naLinha("Horta Viva")
    expect(postados()).toEqual([VINCULOS])
    expect(JSON.parse(fetchMock.mock.calls.find(([url]) => url === VINCULOS)![1]!.body as string)).toEqual({ mentorId: "igor", equipeId: "horta" })
    expect(within(linha("Igor Lemos")).getByText("igor@exemplo.com, acompanha 1 startup")).toBeInTheDocument()
    expect(escolha("Maré Clara")).toHaveValue("")
  })

  it("sem escolha, explica junto do campo, sem pedido, e a explicação sai ao escolher", async () => {
    await abrirCom([HELENA], [startup("horta", "Horta Viva")])
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    expect(await screen.findByRole("alert")).toHaveTextContent(SEM_PESSOA)
    expect(escolha("Horta Viva")).toHaveFocus()
    expect(escolha("Horta Viva")).toBeInvalid()
    expect(escolha("Horta Viva")).toHaveAccessibleDescription(SEM_PESSOA)
    await userEvent.selectOptions(escolha("Horta Viva"), "helena")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(escolha("Horta Viva")).toBeValid()
    expect(postados()).toEqual([])
  })

  it("com falha de rede, mantém a escolha e o foco, e a nova tentativa vincula", async () => {
    await abrirCom([HELENA, IGOR], [startup("horta", "Horta Viva")])
    await userEvent.selectOptions(escolha("Horta Viva"), "igor")
    fetchMock.mockClear().mockRejectedValue(new TypeError("Failed to fetch"))
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    expect(await within(linha("Horta Viva")).findByRole("alert")).toHaveTextContent(`Não foi possível concluir. ${REDE}`)
    expect(escolha("Horta Viva")).toHaveValue("igor")
    expect(botao("Vincular mentor: Horta Viva")).toHaveFocus()
    expect(lidos()).toBe(0)
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    expect(await screen.findByText("1 pessoa, com mentoria de Igor Lemos, igor@exemplo.com")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it.each([
    ["vincular", "Vincular mentor: Horta Viva", undefined, VINCULOS],
    ["encerrar o vínculo", "Encerrar vínculo: Maré Clara", "Encerrar vínculo", `${VINCULOS}/v-mare/encerrar`],
    ["encerrar o acesso", ACESSO_HELENA, "Encerrar acesso", `${MENTORES}/helena/encerrar`],
  ])("ao %s, se só a releitura falhar, a confirmação fecha e a tela mostra a falha de leitura", async (_, abre, confirma, url) => {
    await abrirCom([HELENA], [startup("horta", "Horta Viva"), acompanhada()])
    await userEvent.selectOptions(escolha("Horta Viva"), "helena")
    lerDevagar(() => true)
    const antes = lidos()
    await userEvent.click(botao(abre))
    if (confirma) await userEvent.click(await screen.findByRole("button", { name: confirma }))
    expect(await screen.findByText(LEITURA_FALHOU)).toBeInTheDocument()
    // Uma tentativa e as três repetições do app, uma vez só.
    expect(lidos()).toBe(antes + 4)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.queryByText(/Não foi possível concluir/)).not.toBeInTheDocument()
    await waitFor(() => expect(botao("Tentar novamente")).toHaveFocus())
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Tentar novamente"))
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Administração" })).toHaveFocus())
    expect(screen.getByText("Contas de mentor")).toBeInTheDocument()
    expect(postados()).toEqual([url])
  })

  it("uma falha breve na releitura não tira nada da tela: o digitado, o escolhido e as recusas ficam", async () => {
    await abrirCom([HELENA, IGOR], [startup("duna", "Duna Azul"), startup("horta", "Horta Viva"), acompanhada()], convite("eletronica", "pendente"))
    recusarVinculo(409, { erro: JA_TEM, motivo: "ja_tem_mentor" })
    await userEvent.selectOptions(escolha("Duna Azul"), "igor")
    await userEvent.click(botao("Vincular mentor: Duna Azul"))
    await within(linha("Duna Azul")).findByRole("alert")
    await userEvent.selectOptions(escolha("Horta Viva"), "igor")
    await userEvent.type(campo(), "novo@exemplo.com")

    let falhas = 0
    lerDevagar((url) => url === STARTUPS && falhas++ === 0)
    const lento = fetchMock.getMockImplementation()!
    let recusar = () => {}
    const espera = new Promise<void>((resolve) => (recusar = resolve))
    fetchMock.mockImplementation(async (url, init) => {
      if (!url.endsWith("/reenviar")) return lento(url, init)
      await espera
      return resposta(429, { erro: LIMITE })
    })
    await userEvent.click(botao("Reenviar: eletronica@exemplo.com"))
    await userEvent.click(botao("Encerrar vínculo: Maré Clara"))
    await userEvent.click(await screen.findByRole("button", { name: "Encerrar vínculo" }))
    expect(await screen.findByText("2 pessoas, sem mentor")).toBeInTheDocument()
    expect(falhas).toBe(2)
    recusar()
    expect(await within(linha("eletronica@exemplo.com")).findByRole("alert")).toHaveTextContent(LIMITE)
    expect(campo()).toHaveValue("novo@exemplo.com")
    expect(escolha("Horta Viva")).toHaveValue("igor")
    expect(escolha("Duna Azul")).toHaveValue("igor")
    expect(within(linha("Duna Azul")).getByRole("alert")).toHaveTextContent(JA_TEM)
    await naLinha("Maré Clara")
  })

  it("depois de sair numa falha e voltar, a falha duradoura da releitura ainda traz Tentar novamente", async () => {
    Object.assign(servidor, { mentores: [structuredClone(HELENA)], startups: [acompanhada()] })
    const cliente = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
    const tela = () =>
      render(
        <QueryClientProvider client={cliente}>
          <AdministracaoDaApi />
        </QueryClientProvider>,
      )
    lerDevagar(() => true)
    const primeira = tela()
    await screen.findByText(LEITURA_FALHOU)
    primeira.unmount()
    lerDevagar(() => false)
    tela()
    await screen.findByText("Contas de mentor")
    lerDevagar(() => true)
    await userEvent.click(botao("Encerrar vínculo: Maré Clara"))
    await userEvent.click(await screen.findByRole("button", { name: "Encerrar vínculo" }))
    expect(await screen.findByText(LEITURA_FALHOU)).toBeInTheDocument()
    expect(botao("Tentar novamente")).toBeInTheDocument()
  })

  it("quem sai durante a releitura que falha não encontra a lista antiga ao voltar", async () => {
    Object.assign(servidor, { mentores: [structuredClone(HELENA)], startups: [acompanhada()] })
    const cliente = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, staleTime: 30_000 } } })
    const tela = () =>
      render(
        <QueryClientProvider client={cliente}>
          <AdministracaoDaApi />
        </QueryClientProvider>,
      )
    const primeira = tela()
    await screen.findByText("Contas de mentor")
    lerDevagar(() => true)
    const antes = lidos()
    await userEvent.click(botao("Encerrar vínculo: Maré Clara"))
    await userEvent.click(await screen.findByRole("button", { name: "Encerrar vínculo" }))
    await waitFor(() => expect(lidos()).toBeGreaterThan(antes))
    primeira.unmount()
    await new Promise((resolve) => setTimeout(resolve, 60))
    fetchMock.mockImplementation(atender)
    tela()
    expect(await screen.findByText("2 pessoas, sem mentor")).toBeInTheDocument()
  })

  it("se a ação for recusada e a releitura falhar, a recusa fica, com a lista que havia", async () => {
    await abrirCom([HELENA], [startup("horta", "Horta Viva")])
    await userEvent.selectOptions(escolha("Horta Viva"), "helena")
    fetchMock.mockImplementation(async (_, init) => (init?.method === "POST" ? resposta(409, { erro: JA_TEM, motivo: "ja_tem_mentor" }) : resposta(503)))
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    expect(await within(linha("Horta Viva")).findByRole("alert")).toHaveTextContent(JA_TEM)
    expect(screen.queryByText(LEITURA_FALHOU)).not.toBeInTheDocument()
  })

  it("se outra pessoa vinculou antes, mostra o mentor atual com a explicação, que sai ao encerrar o vínculo", async () => {
    await abrirCom([HELENA, IGOR], [startup("mare", "Maré Clara")])
    await userEvent.selectOptions(escolha("Maré Clara"), "igor")
    recusarVinculo(409, { erro: JA_TEM, motivo: "ja_tem_mentor" }, () => (servidor.startups = [acompanhada()]))
    await userEvent.click(botao("Vincular mentor: Maré Clara"))
    const item = within(linha("Maré Clara"))
    expect(await item.findByText("2 pessoas, com mentoria de Helena Prado, helena@exemplo.com")).toBeInTheDocument()
    expect(await item.findByRole("alert")).toHaveTextContent(JA_TEM)
    await naLinha("Maré Clara")
    fetchMock.mockImplementation(atender)
    await userEvent.click(botao("Encerrar vínculo: Maré Clara"))
    await userEvent.click(await screen.findByRole("button", { name: "Encerrar vínculo" }))
    expect(await item.findByText("2 pessoas, sem mentor")).toBeInTheDocument()
    await waitFor(() => expect(item.queryByRole("alert")).not.toBeInTheDocument())
    // A escolha recusada continua, para a troca seguir.
    expect(escolha("Maré Clara")).toHaveValue("igor")
  })

  it("mentor que perdeu o acesso sai da escolha e não segue escolhido sem aparecer", async () => {
    await abrirCom([HELENA, IGOR], [startup("horta", "Horta Viva")])
    await userEvent.selectOptions(escolha("Horta Viva"), "igor")
    const texto = "O acesso deste mentor foi encerrado. Escolha outro."
    recusarVinculo(409, { erro: texto, motivo: "mentor_sem_acesso" }, () => (servidor.mentores[1].ativo = false))
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    expect(await screen.findByRole("alert")).toHaveTextContent(texto)
    expect(escolha("Horta Viva")).toHaveValue("")
    expect(within(escolha("Horta Viva")).queryByRole("option", { name: /Igor/ })).not.toBeInTheDocument()
    const antes = postados().length
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    expect(await screen.findByText(SEM_PESSOA)).toBeInTheDocument()
    expect(postados()).toHaveLength(antes)
  })

  it("equipe desfeita: a linha fica para explicar, uma vez e sem ações, com o foco nela", async () => {
    await abrirCom([HELENA], [startup("duna", "Duna Azul"), startup("horta", "Horta Viva"), startup("mare", "Maré Clara")])
    await userEvent.selectOptions(escolha("Horta Viva"), "helena")
    recusarVinculo(409, { erro: DESFEITA, motivo: "equipe_encerrada" }, () => servidor.startups.splice(1, 1))
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    const item = within(linha("Horta Viva"))
    expect(await item.findByRole("alert")).toHaveTextContent(DESFEITA)
    expect(item.getAllByText(DESFEITA)).toHaveLength(1)
    expect(item.queryByRole("button")).not.toBeInTheDocument()
    expect(item.queryByRole("combobox")).not.toBeInTheDocument()
    await naLinha("Horta Viva")
    expect([...linha("Horta Viva").parentElement!.children].map((li) => li.querySelector("strong")!.textContent)).toEqual(["Duna Azul", "Horta Viva", "Maré Clara"])
  })

  it("encerra o vínculo com confirmação por teclado e volta a escolher, sem ninguém escolhido", async () => {
    await abrirCom([HELENA], [startup("mare", "Maré Clara", { pessoas: 2 })])
    await userEvent.selectOptions(escolha("Maré Clara"), "helena")
    await userEvent.click(botao("Vincular mentor: Maré Clara"))
    await screen.findByText("2 pessoas, com mentoria de Helena Prado, helena@exemplo.com")
    const dialogo = await confirmarPorTeclado("Encerrar vínculo: Maré Clara", "Encerrar o vínculo de Helena Prado com a Maré Clara?", "Encerrar vínculo")
    expect(dialogo).toHaveAccessibleDescription("Helena Prado deixa de ver a situação dos documentos da Maré Clara. Os registros permanecem.")
    await userEvent.keyboard("{Enter}")
    expect(await screen.findByText("2 pessoas, sem mentor")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await naLinha("Maré Clara")
    expect(postados().at(-1)).toBe(`${VINCULOS}/v-mare/encerrar`)
    expect(escolha("Maré Clara")).toHaveValue("")
  })

  it("ao encerrar o vínculo de uma equipe já desfeita, a confirmação fecha e a linha explica", async () => {
    await abrirCom([HELENA], [acompanhada()])
    await userEvent.click(botao("Encerrar vínculo: Maré Clara"))
    servidor.startups = []
    await userEvent.click(await screen.findByRole("button", { name: "Encerrar vínculo" }))
    expect(await within(linha("Maré Clara")).findByText(DESFEITA)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await naLinha("Maré Clara")
  })

  it("a confirmação aberta continua a tratar do mesmo vínculo, mesmo que a lista mude", async () => {
    await abrirCom([HELENA, IGOR], [startup("horta", "Horta Viva"), acompanhada()])
    let liberar = () => {}
    const espera = new Promise<void>((resolve) => (liberar = resolve))
    fetchMock.mockImplementation(async (url, init) => {
      if (url === VINCULOS) await espera
      return atender(url, init)
    })
    await userEvent.selectOptions(escolha("Horta Viva"), "igor")
    await userEvent.click(botao("Vincular mentor: Horta Viva"))
    await userEvent.click(botao("Encerrar vínculo: Maré Clara"))
    await screen.findByRole("dialog")
    // Outra pessoa trocou o mentor enquanto a pergunta estava na tela.
    Object.assign(servidor.startups[1], { mentor: { id: "igor", nome: "Igor Lemos" }, vinculoId: "v-novo" })
    liberar()
    expect(await screen.findByText("2 pessoas, com mentoria de Igor Lemos, igor@exemplo.com")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Encerrar o vínculo de Helena Prado com a Maré Clara?" })).toBeInTheDocument()
    await userEvent.click(botao("Encerrar vínculo"))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(postados().at(-1)).toBe(`${VINCULOS}/v-mare/encerrar`)
    expect(within(linha("Maré Clara")).getByText("2 pessoas, com mentoria de Igor Lemos, igor@exemplo.com")).toBeInTheDocument()
  })
})

describe("fases", () => {
  const EFEITO = "A fase passa a constar como concluída no mapa da Maré Clara, com o selo."
  const abrirFases = async (...startups: Startup[]) => {
    await abrirCom([HELENA], startups)
    await userEvent.click(botao("Fases: Maré Clara"))
    return within(screen.getByRole("list", { name: "Fases da Maré Clara" })).getAllByRole("listitem")
  }
  const fase = (nome: string) => screen.getByText(nome, { selector: "strong" }).closest("li")!

  it("a lista abre e fecha na própria linha, com as 11 fases, e as de documento não têm ação", async () => {
    const fases = await abrirFases(acompanhada({ fases: [{ numero: 1, concluidaEm: "2027-01-06T15:00:00Z", por: "Rafael Nunes" }, ...ABERTAS.slice(1)] }), startup("horta", "Horta Viva"))
    expect(botao("Fases: Maré Clara")).toHaveAttribute("aria-expanded", "true")
    expect(botao("Fases: Horta Viva")).toHaveAttribute("aria-expanded", "false")
    expect(linha("Maré Clara")).toContainElement(fases[0])
    expect(fases).toHaveLength(11)
    expect(fases[0]).toHaveTextContent("1. Desenvolvimento de HardwareRegistrada por Rafael Nunes em 6 de janeiro de 2027ConcluídaDesfazer")
    expect(fases[1]).toHaveTextContent("2. Descoberta do problema e do clienteO aceite do Plano de Negócios conclui esta fase.")
    expect(fases[2]).toHaveTextContent("3. Business Model CanvasEm abertoRegistrar conclusão")
    expect(fases[4]).toHaveTextContent("5. Levantamento de RequisitosO aceite do Documento de Requisitos conclui esta fase.")
    for (const i of [1, 4]) expect(within(fases[i]).queryByRole("button")).not.toBeInTheDocument()
    await userEvent.click(botao("Fases: Maré Clara"))
    expect(screen.queryByRole("list", { name: "Fases da Maré Clara" })).not.toBeInTheDocument()
  })

  it("registra com a startup e a fase na pergunta, por teclado, uma vez, e leva o foco à fase", async () => {
    await abrirFases(acompanhada())
    const dialogo = await confirmarPorTeclado(
      "Registrar conclusão: Desenvolvimento de Hardware, Maré Clara",
      "Registrar a fase 1, Desenvolvimento de Hardware, como concluída pela Maré Clara?",
      "Registrar conclusão",
    )
    expect(dialogo).toHaveAccessibleDescription(EFEITO)
    expect(postados()).toEqual([])
    await userEvent.keyboard("{Enter}")
    expect(await screen.findByText("Registrada por Rafael Nunes em 6 de janeiro de 2027")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(postados()).toEqual([`${STARTUPS}/mare/fases/1/concluir`])
    await waitFor(() => expect(fase("1. Desenvolvimento de Hardware")).toContainElement(document.activeElement as HTMLElement))
  })

  it("desfaz depois de confirmar, e a fase volta a ficar em aberto", async () => {
    await abrirFases(acompanhada({ fases: [{ numero: 1, concluidaEm: "2027-01-06T15:00:00Z", por: "Rafael Nunes" }, ...ABERTAS.slice(1)] }))
    await userEvent.click(botao("Desfazer: Desenvolvimento de Hardware, Maré Clara"))
    const dialogo = await screen.findByRole("dialog", { name: "Desfazer a conclusão da fase 1, Desenvolvimento de Hardware, da Maré Clara?" })
    expect(dialogo).toHaveAccessibleDescription("A fase volta a ficar em aberto no mapa da Maré Clara. O registro anterior permanece.")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Desfazer" }))
    await waitFor(() => expect(fase("1. Desenvolvimento de Hardware")).toHaveTextContent("Em aberto"))
    expect(postados()).toEqual([`${STARTUPS}/mare/fases/1/desfazer`])
  })

  it("Voltar não registra e devolve o foco ao botão", async () => {
    await abrirFases(acompanhada())
    await userEvent.click(botao("Registrar conclusão: Business Model Canvas, Maré Clara"))
    await userEvent.click(await screen.findByRole("button", { name: "Voltar" }))
    await waitFor(() => expect(botao("Registrar conclusão: Business Model Canvas, Maré Clara")).toHaveFocus())
    expect(postados()).toEqual([])
  })

  it("com a equipe desfeita antes, a confirmação explica, e Voltar leva o foco à linha, sem Fases", async () => {
    await abrirFases(acompanhada())
    fetchMock.mockImplementation(async (url, init) => {
      if (init?.method !== "POST") return atender(url, init)
      servidor.startups = []
      return resposta(409, { erro: DESFEITA, motivo: "equipe_encerrada" })
    })
    await userEvent.click(botao("Registrar conclusão: Business Model Canvas, Maré Clara"))
    const dialogo = await screen.findByRole("dialog")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar conclusão" }))
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(DESFEITA)
    await userEvent.click(within(dialogo).getByRole("button", { name: "Voltar" }))
    await naLinha("Maré Clara")
    expect(within(linha("Maré Clara")).getByText(DESFEITA)).toBeInTheDocument()
    expect(within(linha("Maré Clara")).queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("list", { name: "Fases da Maré Clara" })).not.toBeInTheDocument()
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
})
