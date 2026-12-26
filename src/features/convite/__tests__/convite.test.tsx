import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TelaConvite } from "@/features/convite/components/TelaConvite"
import { MolduraEntrada } from "@/features/entrada/components/MolduraEntrada"
import { resposta } from "@/features/jornada/__tests__/api-falsa"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, expirarSessao, responderConta, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

const TOKEN = "token-ficticio-do-convite"
const OUTRO = "token-ficticio-do-segundo"
const CHAVE = "criarce:convite"
const CONSULTAR = "/api/convites/consultar"
const ACEITAR = "/api/convites/aceitar"
const VALIDO = { situacao: "valido", tipo: "mentor", nomeSugerido: "Helena Prado" }
const INDISPONIVEL = "Este convite não está mais disponível. Peça um novo a quem convidou você."
const OUTRO_USO = "Esta conta já é usada de outra forma. Entre com outro e-mail e peça um novo convite."
const OUTRA_EQUIPE = "Você já participa de uma equipe. Saia dela para aceitar este convite."

const enderecoReal = window.location
const assign = vi.fn()
const pedidos = vi.fn<(url: string, init?: RequestInit) => Promise<ReturnType<typeof resposta>>>()
const corpos = (url: string) => pedidos.mock.calls.filter(([u]) => u === url).map(([, init]) => JSON.parse(init!.body as string) as Record<string, string>)
const guardado = () => sessionStorage.getItem(CHAVE)

/** O endereço que cada pedido encontrou: o token já não pode estar nele. */
let enderecos: string[] = []

beforeEach(async () => {
  sessionStorage.clear()
  usePlanStore.setState(usePlanStore.getInitialState())
  window.history.replaceState(null, "", "/convite")
  pedidos.mockReset().mockResolvedValue(resposta(200, VALIDO))
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    enderecos.push(enderecoReal.href)
    return comToken(pedidos)(url, init)
  })
  responderToken(200)
  responderConta(200)
  await renovarToken()
  enderecos = []
  // O endereço continua o do jsdom; só a navegação é simulada.
  vi.stubGlobal("location", {
    get href() {
      return enderecoReal.href
    },
    get hash() {
      return enderecoReal.hash
    },
    get pathname() {
      return enderecoReal.pathname
    },
    get search() {
      return enderecoReal.search
    },
    assign: assign.mockReset(),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  onlineManager.setOnline(true)
})

function montar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  const tela = render(
    <QueryClientProvider client={queryClient}>
      <TelaConvite comEmail />
    </QueryClientProvider>,
  )
  return { ...tela, queryClient }
}
function abrir(token = TOKEN) {
  window.history.replaceState(null, "", `/convite#${token}`)
  return montar()
}
const titulo = (name: string) => screen.findByRole("heading", { level: 1, name })
const botao = (name: string) => screen.getByRole("button", { name })
const recusar = (motivo: string, erro: string) => resposta(409, { erro, motivo })

describe("token", () => {
  it("sem o link, explica e não faz pedidos", async () => {
    montar()
    const explicacao = await titulo("Abra o convite pelo link do e-mail.")
    await waitFor(() => expect(explicacao).toHaveFocus())
    expect(enderecos).toEqual([])
  })

  it("sai do endereço antes do primeiro pedido e vai só no corpo", async () => {
    expirarSessao()
    pedidos.mockResolvedValue(resposta(401))
    const { queryClient } = abrir()
    await titulo("Você recebeu um convite")
    expect(enderecos.length).toBeGreaterThan(0)
    expect(enderecos.join()).not.toContain(TOKEN)
    expect(pedidos.mock.calls.map(([url]) => url).join()).not.toContain(TOKEN)
    expect(corpos(CONSULTAR)[0]).toEqual({ token: TOKEN })
    expect(enderecoReal.href).toMatch(/\/convite$/)
    expect(guardado()).toBe(TOKEN)
    expect(JSON.stringify(queryClient.getQueryCache().getAll().map((q) => q.queryKey))).not.toContain(TOKEN)
  })

  it("ao recarregar, vale o que está guardado na aba", async () => {
    sessionStorage.setItem(CHAVE, TOKEN)
    montar()
    await titulo("Convite para a mentoria")
    expect(corpos(CONSULTAR)).toEqual([{ token: TOKEN }])
  })

  it("um segundo link na mesma aba substitui o primeiro, mesmo com a primeira consulta em andamento", async () => {
    let responder = () => {}
    pedidos.mockImplementationOnce(() => new Promise((r) => (responder = () => r(resposta(200, { situacao: "indisponivel" })))))
    abrir()
    await waitFor(() => expect(corpos(CONSULTAR)).toHaveLength(1))
    enderecoReal.hash = OUTRO
    await titulo("Convite para a mentoria")
    expect(corpos(CONSULTAR)).toEqual([{ token: TOKEN }, { token: OUTRO }])
    expect(enderecoReal.href).toMatch(/\/convite$/)
    await act(async () => responder())
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Convite para a mentoria")
    expect(guardado()).toBe(OUTRO)
  })

  it.each(["bloqueado", "cheio"])("com o armazenamento %s, vale na memória da página", async (caso) => {
    const erro = () => {
      throw new DOMException("Recusado", "SecurityError")
    }
    if (caso === "bloqueado") vi.spyOn(window, "sessionStorage", "get").mockImplementation(erro)
    else vi.spyOn(Storage.prototype, "setItem").mockImplementation(erro)
    abrir()
    await titulo("Convite para a mentoria")
    expect(enderecoReal.hash).toBe("")
    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(corpos(ACEITAR)).toEqual([{ token: TOKEN, nome: "Helena Prado" }]))
  })
})

it("quando o segundo token não pode ser guardado, o primeiro não fica na aba", async () => {
  abrir()
  await titulo("Convite para a mentoria")
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Cheio", "QuotaExceededError")
  })
  enderecoReal.hash = OUTRO
  await waitFor(() => expect(corpos(CONSULTAR)).toEqual([{ token: TOKEN }, { token: OUTRO }]))
  expect(guardado()).toBeNull()
})

it("enquanto carrega, a região da página tem nome", () => {
  pedidos.mockImplementation(() => new Promise(() => {}))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MolduraEntrada>
        <TelaConvite comEmail />
      </MolduraEntrada>
    </QueryClientProvider>,
  )
  expect(screen.getByRole("region", { name: "Carregando" })).toBeInTheDocument()
})

describe("sem sessão", () => {
  it("oferece as opções da entrada, com volta ao convite e sem o link para a outra entrada", async () => {
    expirarSessao()
    pedidos.mockResolvedValue(resposta(401))
    abrir()
    await titulo("Você recebeu um convite")
    expect(screen.getByText("Entre com o e-mail que recebeu o convite.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Entrar com Google" })).toHaveAttribute("href", "/auth/google?destino=convite")
    expect(screen.queryByRole("link", { name: "Sou de uma startup" })).not.toBeInTheDocument()
    expect(guardado()).toBe(TOKEN)
  })

  it("depois da entrada por e-mail, recarrega a página, que consulta sozinha", async () => {
    expirarSessao()
    pedidos.mockImplementation(async (url) => resposta(url === "/auth/senha" ? 204 : 401))
    const { unmount } = abrir()
    await userEvent.type(await screen.findByLabelText("E-mail"), "helena@exemplo.com")
    await userEvent.type(screen.getByLabelText("Senha"), "senha-ficticia{Enter}")
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/convite"))
    // Até a página sair, outro clique repetiria a entrada.
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(botao("Entrar")).toBeDisabled()

    unmount()
    responderToken(200)
    pedidos.mockResolvedValue(resposta(200, VALIDO)).mockClear()
    montar()
    await titulo("Convite para a mentoria")
    expect(corpos(CONSULTAR)[0]).toEqual({ token: TOKEN })
  })

  it("a volta da rede não apaga o que a pessoa digita", async () => {
    expirarSessao()
    pedidos.mockResolvedValue(resposta(401))
    abrir()
    await userEvent.type(await screen.findByLabelText("E-mail"), "helena@exemplo.com")
    const antes = enderecos.length
    act(() => {
      onlineManager.setOnline(false)
      onlineManager.setOnline(true)
    })
    await waitFor(() => expect(enderecos.length).toBeGreaterThan(antes))
    expect(screen.getByLabelText("E-mail")).toHaveValue("helena@exemplo.com")
  })
})

describe("convite de mentor", () => {
  it("confirma o nome, aceita, esquece o token e vai à área do mentor", async () => {
    abrir()
    await titulo("Convite para a mentoria")
    const nome = screen.getByRole("textbox", { name: "Nome" })
    expect(nome).toHaveValue("Helena Prado")
    await userEvent.clear(nome)
    await userEvent.type(nome, "Helena P. Prado")
    pedidos.mockResolvedValue(resposta(200, { tipo: "mentor" }))
    await userEvent.click(botao("Aceitar convite"))
    // Página inteira: a conta lida antes do aceite, ainda de startup, fica para trás.
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/mentor"))
    expect(corpos(ACEITAR)).toEqual([{ token: TOKEN, nome: "Helena P. Prado" }])
    expect(guardado()).toBeNull()
  })

  it("um clique duplo envia um só aceite", async () => {
    abrir()
    await titulo("Convite para a mentoria")
    pedidos.mockImplementation(() => new Promise(() => {}))
    await userEvent.dblClick(botao("Aceitar convite"))
    expect(corpos(ACEITAR)).toHaveLength(1)
  })

  it("com a resposta do aceite perdida, repetir termina no mesmo sucesso", async () => {
    abrir()
    await titulo("Convite para a mentoria")
    pedidos.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await userEvent.click(botao("Aceitar convite"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível aceitar o convite. Confira a conexão e tente novamente.")
    expect(guardado()).toBe(TOKEN)
    pedidos.mockResolvedValue(resposta(200, { tipo: "mentor" }))
    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/mentor"))
    expect(guardado()).toBeNull()
  })

  it("sem o nome, mostra o texto da API junto do campo", async () => {
    const aviso = "Informe seu nome, com até 120 caracteres."
    pedidos.mockResolvedValueOnce(resposta(200, { ...VALIDO, nomeSugerido: null }))
    abrir()
    await titulo("Convite para a mentoria")
    const nome = screen.getByRole("textbox", { name: "Nome" })
    expect(nome).toHaveValue("")
    pedidos.mockResolvedValue(resposta(400, { erro: aviso }))
    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(nome).toHaveAccessibleDescription(aviso))
    expect(nome).toHaveFocus()
    expect(nome).toBeInvalid()
    expect(guardado()).toBe(TOKEN)
  })

  it.each([
    ["outro_email", "Este convite é de outro e-mail", TOKEN],
    ["recusado", "Você recebeu um convite", TOKEN],
    ["indisponivel", "Convite não disponível", null],
  ])("recusa %s no aceite leva à situação correspondente", async (motivo, esperado, restante) => {
    abrir()
    await titulo("Convite para a mentoria")
    pedidos.mockResolvedValue(recusar(motivo, OUTRO_USO))
    await userEvent.click(botao("Aceitar convite"))
    expect(await titulo(esperado)).toHaveFocus()
    if (motivo === "recusado") expect(screen.getByText(OUTRO_USO)).toBeInTheDocument()
    expect(guardado()).toBe(restante)
    expect(assign).not.toHaveBeenCalled()
  })

  it("com a sessão encerrada no aceite, pede a entrada e mantém o token", async () => {
    abrir()
    await titulo("Convite para a mentoria")
    expirarSessao()
    pedidos.mockResolvedValue(resposta(401))
    await userEvent.click(botao("Aceitar convite"))
    await titulo("Você recebeu um convite")
    expect(screen.getByRole("link", { name: "Entrar com Google" })).toBeInTheDocument()
    expect(guardado()).toBe(TOKEN)
  })
})

describe("convite de equipe", () => {
  const DE_EQUIPE = {
    situacao: "valido",
    tipo: "equipe",
    startup: "Maré Clara",
    documentos: [
      { id: "d1", nome: "Sensores de maré", tipo: "plano" },
      { id: "d2", nome: "Boia conectada", tipo: "plano" },
    ],
    repetidos: [] as string[],
  }
  const TITULO = "Convite para a equipe da Maré Clara"
  const EMPRESA = "Boia conectada"
  /** O que cada rota responde; cada teste troca o que precisar. */
  let rotas: Record<string, () => unknown>
  const abrirConvite = async (mudanca = {}) => {
    rotas = {
      [CONSULTAR]: () => resposta(200, { ...DE_EQUIPE, ...mudanca }),
      [ACEITAR]: () => resposta(200, { tipo: "equipe" }),
    }
    pedidos.mockImplementation(async (url) => rotas[url in rotas ? url : "plano"]() as ReturnType<typeof resposta>)
    abrir()
    expect(await titulo(TITULO)).toHaveFocus()
  }
  function deixarTexto() {
    const plano = { ...planoPadrao("Plano"), id: "p1" }
    usePlanStore.getState().hidratar(plano)
    usePlanStore.getState().atualizarSecao("capa", { ...plano.capa, empresa: EMPRESA })
  }

  it("mostra a startup, os documentos e o efeito antes do aceite, que leva à jornada", async () => {
    await abrirConvite()
    expect(screen.getByText("Você passa a ver e editar a jornada e os documentos da equipe.")).toBeInTheDocument()
    expect(screen.getByText("Os colegas passam a ver e editar estes documentos seus:")).toBeInTheDocument()
    expect(screen.getAllByRole("listitem").map((i) => i.textContent)).toEqual(["Plano de Negócios: Sensores de maré", "Plano de Negócios: Boia conectada"])
    expect(screen.getByText("Se você sair da equipe, volta a eles como estavam no dia da entrada.")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()

    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/jornada"))
    expect(corpos(ACEITAR)).toEqual([{ token: TOKEN }])
    expect(guardado()).toBeNull()
    // Até a página sair, outro clique não repete o aceite.
    expect(botao("Aceitar convite")).toHaveAttribute("aria-disabled", "true")
  })

  it("sem documentos, explica", async () => {
    await abrirConvite({ documentos: [] })
    expect(screen.getByText("Você ainda não tem documentos para levar à equipe.")).toBeInTheDocument()
    expect(screen.queryByRole("list")).not.toBeInTheDocument()
    expect(screen.queryByText(/volta a eles/)).not.toBeInTheDocument()
  })

  it("com a resposta perdida, repetir termina no mesmo sucesso", async () => {
    await abrirConvite()
    rotas[ACEITAR] = () => {
      throw new TypeError("Failed to fetch")
    }
    await userEvent.click(botao("Aceitar convite"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível aceitar o convite. Confira a conexão e tente novamente.")
    expect(botao("Aceitar convite")).toHaveFocus()
    expect(guardado()).toBe(TOKEN)
    // Já aceito, o convite vem sem documentos.
    rotas[CONSULTAR] = () => resposta(200, { ...DE_EQUIPE, documentos: [] })
    rotas[ACEITAR] = () => resposta(200, { tipo: "equipe" })
    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/jornada"))
  })

  it("um documento criado em outra aba aparece na lista antes do aceite", async () => {
    await abrirConvite()
    rotas[CONSULTAR] = () => resposta(200, { ...DE_EQUIPE, documentos: [...DE_EQUIPE.documentos, { id: "d3", nome: "Rede de sensores", tipo: "plano" }] })
    await userEvent.click(botao("Aceitar convite"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Os seus documentos mudaram. Confira a lista antes de aceitar.")
    expect(screen.getByText("Plano de Negócios: Rede de sensores")).toBeInTheDocument()
    expect(corpos(ACEITAR)).toEqual([])
    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/jornada"))
  })

  const REQUISITOS = { id: "requisitos", nome: "Documento de Requisitos", tipo: "requisitos" }
  const LEVANTAMENTO = { id: "levantamento", nome: "Levantamento Técnico", tipo: "levantamento" }
  const repetido = (nome: string) => `A equipe já tem um ${nome}. O seu fica guardado na sua conta e volta se você sair. Copie dele o que quiser aproveitar.`

  it("o documento que a equipe também tem sai da lista, com o aviso do que acontece com ele", async () => {
    await abrirConvite({ documentos: [REQUISITOS, LEVANTAMENTO], repetidos: ["requisitos"] })
    expect(screen.getAllByRole("listitem").map((i) => i.textContent)).toEqual(["Levantamento Técnico"])
    expect(screen.getByText(repetido("Documento de Requisitos"))).toBeInTheDocument()
  })

  it("com todos repetidos, não há lista nem a frase de quem não tem documentos", async () => {
    await abrirConvite({ documentos: [REQUISITOS, LEVANTAMENTO], repetidos: ["requisitos", "levantamento"] })
    expect(screen.queryByRole("list")).not.toBeInTheDocument()
    for (const nome of ["Documento de Requisitos", "Levantamento Técnico"]) expect(screen.getByText(repetido(nome))).toBeInTheDocument()
    expect(screen.queryByText(/ainda não tem documentos/)).not.toBeInTheDocument()
    expect(screen.queryByText(/volta a eles/)).not.toBeInTheDocument()
  })

  it("a equipe criou o documento depois da consulta: nada é aceito, e o aviso aparece", async () => {
    await abrirConvite({ documentos: [REQUISITOS] })
    rotas[CONSULTAR] = () => resposta(200, { ...DE_EQUIPE, documentos: [REQUISITOS], repetidos: ["requisitos"] })
    await userEvent.click(botao("Aceitar convite"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Os seus documentos mudaram. Confira a lista antes de aceitar.")
    expect(screen.getByText(repetido("Documento de Requisitos"))).toBeInTheDocument()
    expect(corpos(ACEITAR)).toEqual([])
    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/jornada"))
  })

  it("o texto por salvar é gravado antes do aceite", async () => {
    await abrirConvite()
    deixarTexto()
    rotas.plano = () => resposta(200, { ...usePlanStore.getState().plano, atualizadoEm: "2026-12-25T00:00:00Z" })
    await userEvent.click(botao("Aceitar convite"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/jornada"))
    const metodos = pedidos.mock.calls.map(([url, init]) => `${init?.method} ${url}`)
    expect(metodos.findIndex((m) => m.startsWith("PATCH"))).toBeGreaterThan(-1)
    expect(metodos.findIndex((m) => m.startsWith("PATCH"))).toBeLessThan(metodos.indexOf(`POST ${ACEITAR}`))
  })

  it("se o texto não puder ser salvo, o convite não é aceito, e a tela leva ao plano", async () => {
    await abrirConvite()
    deixarTexto()
    rotas.plano = () => resposta(503)
    await userEvent.click(botao("Aceitar convite"))
    expect(await screen.findByRole("alert")).toHaveTextContent(`Não foi possível salvar suas alterações em ${EMPRESA}, e por isso nada foi mudado.`)
    expect(screen.getByRole("link", { name: "Abrir o plano" })).toHaveAttribute("href", "/planos/p1/capa")
    expect(corpos(ACEITAR)).toEqual([])
    expect(usePlanStore.getState().plano?.capa.empresa).toBe(EMPRESA)
  })

  it("quem entrou em outra equipe nesse meio-tempo vê a recusa", async () => {
    await abrirConvite()
    rotas[ACEITAR] = () => recusar("recusado", OUTRA_EQUIPE)
    await userEvent.click(botao("Aceitar convite"))
    expect(await screen.findByText(OUTRA_EQUIPE)).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()
  })
})

describe("outras situações", () => {
  it("outro e-mail: sair mantém o token e pede a entrada", async () => {
    pedidos.mockResolvedValue(resposta(200, { situacao: "outro-email" }))
    abrir()
    await titulo("Este convite é de outro e-mail")
    expect(screen.getByText("Para aceitar, entre com o e-mail que recebeu o convite.")).toBeInTheDocument()
    pedidos.mockResolvedValueOnce(resposta(503))
    await userEvent.click(botao("Sair e entrar com outro e-mail"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível sair. Tente novamente.")

    pedidos.mockResolvedValue(resposta(204))
    await userEvent.click(botao("Sair e entrar com outro e-mail"))
    expect(await titulo("Você recebeu um convite")).toHaveFocus()
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument()
    expect(pedidos).toHaveBeenLastCalledWith("/auth/logout", { method: "POST" })
    expect(guardado()).toBe(TOKEN)
  })

  it.each([
    [OUTRO_USO, "criarce", "/administracao"],
    [OUTRO_USO, "mentor", "/mentor"],
    [OUTRA_EQUIPE, "startup", "/jornada"],
  ])("recusado (%s): a conta %s vai à própria área, e o token fica", async (texto, tipo, destino) => {
    responderConta(200, { tipo })
    pedidos.mockResolvedValue(resposta(200, { situacao: "recusado", texto }))
    abrir()
    expect(await screen.findByText(texto)).toBeInTheDocument()
    await userEvent.click(botao("Ir para a minha conta"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith(destino))
    expect(guardado()).toBe(TOKEN)
  })

  it("recusado: a falha ao ler a conta aparece, e o botão tenta de novo", async () => {
    responderConta(503)
    pedidos.mockResolvedValue(resposta(200, { situacao: "recusado", texto: OUTRO_USO }))
    abrir()
    await titulo("Você recebeu um convite")
    await userEvent.click(botao("Ir para a minha conta"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar sua conta. Confira a conexão e tente novamente.")
    expect(assign).not.toHaveBeenCalled()
    expect(guardado()).toBe(TOKEN)
    responderConta(200, { tipo: "mentor" })
    await userEvent.click(botao("Ir para a minha conta"))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/mentor"))
  })

  it("recusa com texto do servidor aparece na hora, sem repetir o pedido", async () => {
    const aviso = "Muitas tentativas. Aguarde um pouco e tente novamente."
    pedidos.mockResolvedValue(resposta(429, { erro: aviso }))
    abrir()
    expect(await screen.findByRole("alert")).toHaveTextContent(aviso)
    expect(corpos(CONSULTAR)).toHaveLength(1)
    expect(botao("Tentar novamente")).toBeEnabled()
    expect(guardado()).toBe(TOKEN)
  })

  it("indisponível: explica e esquece o token", async () => {
    pedidos.mockResolvedValue(resposta(200, { situacao: "indisponivel" }))
    abrir()
    await titulo("Convite não disponível")
    expect(screen.getByText(INDISPONIVEL)).toBeInTheDocument()
    expect(guardado()).toBeNull()
  })

  it("falha de rede não é falta de sessão, e Tentar novamente recupera sem reabrir o e-mail", async () => {
    pedidos.mockRejectedValue(new TypeError("Failed to fetch"))
    abrir()
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível abrir o convite. Confira a conexão e tente novamente.")
    // Sem resposta do servidor, a consulta se repete sozinha antes do aviso.
    expect(corpos(CONSULTAR)).toHaveLength(4)
    expect(screen.queryByRole("link", { name: "Entrar com Google" })).not.toBeInTheDocument()
    expect(guardado()).toBe(TOKEN)
    pedidos.mockResolvedValue(resposta(200, VALIDO))
    await userEvent.click(botao("Tentar novamente"))
    expect(await titulo("Convite para a mentoria")).toHaveFocus()
  })
})
