import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import EquipePage from "@/app/equipe/page"
import type { Convite } from "@/features/convite/enviados"
import { EquipeDaApi } from "@/features/equipe/components/EquipeDaApi"
import type { Equipe, LeituraEquipe, Pessoa } from "@/features/equipe/tipos"
import { jornada, resposta } from "@/features/jornada/__tests__/api-falsa"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, expirarSessao, pedidoDeDocumentos, responderDocumento, responderLista, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const SEM_RESPOSTA = "Não foi possível confirmar. Confira a conexão e tente novamente."
const SO_REPRESENTANTE = "Só a pessoa representante pode fazer isso."
const SAIU = "Você não participa mais da equipe que estava nesta tela."
const LIMITE = "A equipe enviou muitos convites na última hora. Aguarde para enviar outro."

const pessoa = (id: string, nome: string | null, mudanca: Partial<Pessoa> = {}): Pessoa => ({
  id,
  nome,
  email: nome ? null : `${id}@exemplo.com`,
  funcao: nome && "Produto",
  papel: "integrante",
  voce: false,
  ...mudanca,
})
const caio = pessoa("p-caio", "Caio Torres", { funcao: "Coordenação", papel: "representante", voce: true })
const bruna = pessoa("p-bruna", "Bruna Reis")
const convite = (id: string, mudanca: Partial<Convite> = {}): Convite => ({
  id,
  email: `${id}@exemplo.com`,
  situacao: "pendente",
  criadoEm: "2026-12-24T15:00:00Z",
  validoAte: "2026-12-31T15:00:00Z",
  encerradoEm: null,
  ...mudanca,
})
const equipe = (mudanca: Partial<Equipe> = {}): Equipe => {
  const pessoas = mudanca.pessoas ?? [caio]
  return {
    id: "e-1",
    startup: "Maré Clara",
    situacao: pessoas.length > 1 ? "formada" : "em-formacao",
    representante: true,
    pessoas,
    convites: [],
    emailConfigurado: true,
    ...mudanca,
  }
}
const formada = () => equipe({ pessoas: [caio, bruna] })
const paraIntegrante = () =>
  equipe({ representante: false, convites: null, pessoas: [{ ...caio, voce: false }, { ...bruna, voce: true }] })

/** O que o servidor tem gravado; cada teste troca o que precisar. */
let servidor: { equipe: Equipe | null; documentos: LeituraEquipe["documentos"]; jornada: typeof jornada | null }
let aoPostar: (url: string) => unknown

let aoGravar: () => unknown
async function atender(url: string, init?: RequestInit): Promise<unknown> {
  if (url === "/api/jornada") return resposta(200, { jornada: servidor.jornada, nomeSugerido: null, equipe: null })
  if (url === "/api/equipe" && !init?.method) return resposta(200, structuredClone({ equipe: servidor.equipe, documentos: servidor.documentos }))
  if (init?.method === "PATCH") return aoGravar()
  return aoPostar(url)
}
const fetchMock = vi.fn(atender)
const postados = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([url, init]) => [url, init?.body && JSON.parse(init.body as string)])
const metodos = () => fetchMock.mock.calls.flatMap(([, init]) => init?.method ?? [])
const lidas = () => fetchMock.mock.calls.filter(([url, init]) => url === "/api/equipe" && !init?.method).length
const recusar = (status: number, erro: string, motivo?: string) => () => resposta(status, { erro, motivo })
const cair = () => {
  throw new TypeError("Failed to fetch")
}
const assign = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(fetchMock as never))
  responderToken(200)
  responderDocumento()
  await renovarToken()
  vi.stubGlobal("location", { ...window.location, assign: assign.mockReset() })
  fetchMock.mockReset().mockImplementation(atender)
  replace.mockReset()
  usePlanStore.setState(usePlanStore.getInitialState())
  servidor = { equipe: null, documentos: [], jornada }
  aoPostar = (url) => {
    throw new Error(`Pedido inesperado: ${url}`)
  }
  aoGravar = () => resposta(503)
})
afterEach(() => {
  document.querySelectorAll("body > input").forEach((e) => e.remove())
  vi.unstubAllGlobals()
  onlineManager.setOnline(true)
})

function montar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, staleTime: 30_000 } } })
  render(
    <QueryClientProvider client={queryClient}>
      <EquipeDaApi />
    </QueryClientProvider>,
  )
  return queryClient
}
async function abrir(lida: Equipe | null) {
  servidor.equipe = lida
  const queryClient = montar()
  await screen.findByRole("heading", { level: 1 })
  return queryClient
}
const botao = (name: string) => screen.getByRole("button", { name })
const campo = () => screen.getByRole("textbox", { name: "E-mail do colega" })
const clicar = (name: string) => userEvent.click(botao(name))
const secao = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("section")!
const aviso = () => screen.findByRole("alert")

function deixarTexto(empresa = "Horta Viva", id = "p1") {
  const plano = { ...planoPadrao("Plano"), id }
  usePlanStore.getState().hidratar(plano)
  usePlanStore.getState().atualizarSecao("capa", { ...plano.capa, empresa })
}
/** Como no formulário: o plano está aberto, e o texto só chega à store quando o campo perde o foco. */
function digitarSemSair() {
  const plano = { ...planoPadrao("Plano"), id: "p1" }
  usePlanStore.getState().hidratar(plano)
  const campoDoPlano = document.body.appendChild(document.createElement("input"))
  campoDoPlano.addEventListener("focusout", () => usePlanStore.getState().atualizarSecao("capa", { ...plano.capa, empresa: "Horta Viva" }), { once: true })
  campoDoPlano.focus()
}
const textoGuardado = () => {
  const { plano, dirty } = usePlanStore.getState()
  return dirty.has("capa") && plano?.capa.empresa
}

describe("leitura", () => {
  it("em falha, explica e Tentar novamente recupera", async () => {
    servidor.equipe = equipe()
    fetchMock.mockImplementation(cair)
    montar()
    expect(await aviso()).toHaveTextContent("Não foi possível carregar a sua equipe.")
    fetchMock.mockImplementation(atender)
    await clicar("Tentar novamente")
    expect(await screen.findByRole("heading", { level: 1, name: "Equipe da Maré Clara" })).toBeInTheDocument()
  })

  it("sem equipe e sem perfil, leva às boas-vindas", async () => {
    servidor.jornada = null
    montar()
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/jornada/boas-vindas"))
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  })

  it("com equipe, quem ainda não tem perfil vê a tela e pode sair", async () => {
    servidor.jornada = null
    await abrir(paraIntegrante())
    expect(botao("Sair da equipe")).toBeEnabled()
    expect(replace).not.toHaveBeenCalled()
  })
})

describe("antes de criar", () => {
  it("mostra o Ivo, o que muda e os documentos, e só cria com o clique", async () => {
    servidor.documentos = [
      { id: "d1", nome: "Horta Viva", tipo: "plano" },
      { id: "d2", nome: "Irrigação por sensores", tipo: "plano" },
      { id: "requisitos", nome: "Documento de Requisitos", tipo: "requisitos" },
    ]
    await abrir(null)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Equipe da Horta Viva")
    expect(screen.getByText("Ivo Criativo")).toBeInTheDocument()
    const itens = within(secao("Documentos que passam a ser da equipe")).getAllByRole("listitem")
    expect(itens.map((i) => i.textContent)).toEqual(["Plano de Negócios: Horta Viva", "Plano de Negócios: Irrigação por sensores", "Documento de Requisitos"])
    expect(postados()).toEqual([])

    aoPostar = () => resposta(201, equipe())
    await clicar("Criar equipe")
    // Página inteira: a store e o cache guardam os documentos da conta anterior.
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/equipe"))
    expect(postados()).toEqual([["/api/equipe", undefined]])
    // Até a página sair, outro clique não repete o pedido.
    expect(botao("Criar equipe")).toHaveAttribute("aria-disabled", "true")
  })

  it("sem documentos, explica", async () => {
    await abrir(null)
    expect(screen.getByText("Você ainda não tem documentos. Os que a equipe criar ficam visíveis para todos.")).toBeInTheDocument()
  })

  it("com a resposta perdida, nada é presumido: a equipe é relida, e a criação que deu certo segue", async () => {
    await abrir(null)
    aoPostar = cair
    await clicar("Criar equipe")
    expect(await aviso()).toHaveTextContent(SEM_RESPOSTA)
    expect(assign).not.toHaveBeenCalled()
    // A conferência antes do pedido e a releitura depois da falha.
    expect(lidas()).toBe(3)

    aoPostar = () => {
      servidor.equipe = equipe()
      return cair()
    }
    await clicar("Criar equipe")
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/equipe"))
  })
})

describe("texto por salvar", () => {
  it("alteracao_pendente_e_salva_antes_de_trocar_de_conta", async () => {
    await abrir(null)
    deixarTexto()
    aoGravar = () => resposta(200, { ...usePlanStore.getState().plano, atualizadoEm: "2026-12-25T00:00:00Z" })
    aoPostar = () => resposta(201, equipe())
    await clicar("Criar equipe")
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/equipe"))
    expect(metodos()).toEqual(["PATCH", "POST"])
    expect(usePlanStore.getState().dirty.size).toBe(0)
  })

  it.each([
    ["falha ao gravar", () => resposta(503)],
    ["conflito", () => resposta(409, { erro: "Recusado.", motivo: "secao_alterada" })],
  ])("com %s, a saída não segue, e a confirmação leva ao plano", async (_caso, gravar) => {
    await abrir(paraIntegrante())
    deixarTexto()
    aoGravar = gravar
    await clicar("Sair da equipe")
    const dialogo = await screen.findByRole("dialog")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Sair da equipe" }))
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent("Não foi possível salvar suas alterações em Horta Viva, e por isso nada foi mudado.")
    expect(within(dialogo).getByRole("link", { name: "Abrir o plano" })).toHaveAttribute("href", "/planos/p1/capa")
    expect(postados()).toEqual([])
    expect(assign).not.toHaveBeenCalled()
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("Horta Viva")
  })

  it("com mais de um plano por salvar, a explicação nomeia todos", async () => {
    await abrir(null)
    deixarTexto()
    deixarTexto("Boia Azul", "p2")
    await clicar("Criar equipe")
    expect(await aviso()).toHaveTextContent(
      "Não foi possível salvar suas alterações em Boia Azul e Horta Viva, e por isso nada foi mudado. Abra o plano, resolva o que falta e tente novamente. Abrir o plano",
    )
    expect(postados()).toEqual([])
  })

  it("sem a resposta e sem a releitura, os documentos lidos saem da memória", async () => {
    const queryClient = await abrir(paraIntegrante())
    queryClient.setQueryData(["plans"], [{ id: "p1" }])
    aoPostar = () => {
      fetchMock.mockImplementation(cair)
      return cair()
    }
    await clicar("Sair da equipe")
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sair da equipe" }))
    expect(await aviso()).toHaveTextContent(SEM_RESPOSTA)
    expect(queryClient.getQueryData(["plans"])).toBeUndefined()
  })

  it("sem a resposta e sem a releitura, o texto ainda no campo em foco continua", async () => {
    await abrir(null)
    let responder = () => {}
    aoPostar = () => new Promise((_, r) => (responder = () => r(new TypeError("Failed to fetch"))))
    await clicar("Criar equipe")
    await waitFor(() => expect(postados()).toHaveLength(1))
    digitarSemSair()
    fetchMock.mockImplementation(cair)
    await act(async () => responder())
    expect(await aviso()).toHaveTextContent(SEM_RESPOSTA)
    expect(textoGuardado()).toBe("Horta Viva")
  })

  it.each([
    ["já guardado", () => deixarTexto()],
    ["ainda no campo em foco", digitarSemSair],
    ["fora do formato", () => usePlanStore.setState({ rascunhoInvalido: true })],
  ])("quem escreve em um plano antes da resposta, com o texto %s, continua nele", async (_caso, escrever) => {
    const queryClient = await abrir(null)
    queryClient.setQueryData(["plans"], [{ id: "p1" }])
    let responder = () => {}
    aoPostar = () => new Promise((r) => (responder = () => r(resposta(201, equipe()))))
    await clicar("Criar equipe")
    await waitFor(() => expect(postados()).toHaveLength(1))
    escrever()
    const { revisao } = usePlanStore.getState()
    await act(async () => responder())
    await waitFor(() => expect(queryClient.getQueryData(["plans"])).toBeUndefined())
    expect(assign).not.toHaveBeenCalled()
    const { rascunhoInvalido } = usePlanStore.getState()
    expect(rascunhoInvalido || textoGuardado() === "Horta Viva").toBe(true)
    if (rascunhoInvalido) expect(usePlanStore.getState().revisao).toBe(revisao)
  })
})

describe("situações da equipe", () => {
  it("em formação: uma pessoa, convites e Desfazer equipe, sem o Ivo", async () => {
    await abrir(equipe({ convites: [convite("bruna")] }))
    expect(screen.getByText("Equipe em formação")).toBeInTheDocument()
    expect(screen.getByText("A equipe fica formada com a segunda pessoa. Até lá, tudo continua editável.")).toBeInTheDocument()
    expect(screen.queryByText("Ivo Criativo")).not.toBeInTheDocument()
    const [linha] = within(secao("Pessoas")).getAllByRole("listitem")
    expect(linha).toHaveTextContent("Caio Torres (você)CoordenaçãoRepresentante")
    expect(within(linha).queryByRole("button")).not.toBeInTheDocument()
    expect(within(secao("Convites")).getByText("Válido até 31 de dezembro de 2026")).toBeInTheDocument()
    expect(botao("Desfazer equipe")).toBeEnabled()
    expect(screen.queryByRole("button", { name: "Sair da equipe" })).not.toBeInTheDocument()
  })

  it("formada: a representante age sobre o colega, e a saída explica o que falta", async () => {
    await abrir(formada())
    expect(screen.getByText("Equipe formada")).toBeInTheDocument()
    expect(botao("Passar representação: Bruna Reis")).toBeEnabled()
    expect(botao("Encerrar: Bruna Reis")).toBeEnabled()
    expect(botao("Sair da equipe")).toHaveAttribute("aria-disabled", "true")
    expect(botao("Sair da equipe")).toHaveAccessibleDescription("Para sair, passe antes a representação a um colega.")
    expect(screen.queryByRole("button", { name: "Desfazer equipe" })).not.toBeInTheDocument()
  })

  it("integrante não vê convites nem ações sobre colegas", async () => {
    await abrir(paraIntegrante())
    expect(within(secao("Pessoas")).queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Convites" })).not.toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(botao("Sair da equipe")).toBeEnabled()
  })

  it("pessoa sem nome gravado aparece pelo e-mail", async () => {
    await abrir(equipe({ pessoas: [caio, pessoa("nova", null)] }))
    expect(within(secao("Pessoas")).getByText("nova@exemplo.com")).toBeInTheDocument()
    expect(botao("Encerrar: nova@exemplo.com")).toBeInTheDocument()
  })
})

describe("confirmações", () => {
  const casos: [string, () => Equipe, string, string, string, string][] = [
    ["encerrar", formada, "Encerrar: Bruna Reis", "Encerrar a participação de Bruna Reis?", "Os documentos ficam com a equipe. Bruna volta aos que trouxe, como estavam no dia da entrada.", "Encerrar participação"],
    ["representar", formada, "Passar representação: Bruna Reis", "Passar a representação a Bruna Reis?", "Bruna passa a convidar colegas e a encerrar participações. Você continua na equipe, como integrante.", "Passar representação"],
    ["sair", paraIntegrante, "Sair da equipe", "Sair da equipe da Maré Clara?", "Os documentos ficam com a equipe. Você volta aos que trouxe, como estavam no dia da entrada.", "Sair da equipe"],
    ["desfazer", equipe, "Desfazer equipe", "Desfazer a equipe da Maré Clara?", "Os documentos voltam para a sua conta, no estado mais recente. Se você guardou um do mesmo tipo ao entrar, vale o da equipe. Os convites pendentes e o vínculo com o mentor terminam.", "Desfazer equipe"],
  ]

  it.each(casos)("%s diz o efeito, e Esc volta ao botão sem agir", async (_nome, lida, abre, titulo, efeito, acao) => {
    await abrir(lida())
    await clicar(abre)
    const dialogo = await screen.findByRole("dialog", { name: titulo })
    expect(dialogo).toHaveAccessibleDescription(efeito)
    expect(within(dialogo).getByRole("button", { name: acao })).toBeInTheDocument()
    await waitFor(() => expect(dialogo).toHaveFocus())
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(botao(abre)).toHaveFocus())
    expect(postados()).toEqual([])
  })

  it.each([
    ["com um envio", () => responderDocumento({ enviadoEm: "2026-12-20T12:00:00.000Z" }), "Envios, pareceres e fases concluídas"],
    ["com uma lista recebida", () => responderLista("2026-12-20T12:00:00.000Z"), "Envios, pareceres, listas de compras e fases concluídas"],
    ["sem a leitura dos documentos", () => pedidoDeDocumentos.mockImplementation(async () => resposta(503)), "Envios, pareceres, listas de compras e fases concluídas"],
  ])("desfazer, %s, diz que o histórico fica com a equipe", async (_, preparar, oQueFica) => {
    preparar()
    await abrir(equipe())
    await clicar("Desfazer equipe")
    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(new RegExp(`terminam\\. ${oQueFica} ficam guardados com esta equipe e não passam à próxima\\.$`))
  })

  const confirmar = async (abre: string, acao: string) => {
    await clicar(abre)
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: acao }))
  }

  it("encerrar retira a pessoa pela participação, e o foco vai para Pessoas", async () => {
    await abrir(formada())
    aoPostar = () => resposta(200, equipe())
    await confirmar("Encerrar: Bruna Reis", "Encerrar participação")
    await waitFor(() => expect(screen.queryByText("Bruna Reis")).not.toBeInTheDocument())
    expect(postados()).toEqual([["/api/equipe/pessoas/p-bruna/encerrar", undefined]])
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Pessoas" })).toHaveFocus())
    expect(assign).not.toHaveBeenCalled()
  })

  it("passar a representação muda a tela, que diz quem representa", async () => {
    await abrir(formada())
    aoPostar = () => resposta(200, { ...paraIntegrante(), pessoas: [{ ...caio, papel: "integrante" }, { ...bruna, papel: "representante" }] })
    await confirmar("Passar representação: Bruna Reis", "Passar representação")
    expect(await screen.findByText("Bruna Reis agora representa a equipe.")).toHaveRole("status")
    expect(postados()).toEqual([["/api/equipe/pessoas/p-bruna/representar", undefined]])
    expect(screen.queryByRole("heading", { name: "Convites" })).not.toBeInTheDocument()
    expect(botao("Sair da equipe")).toBeEnabled()
  })

  it.each([
    ["sair", paraIntegrante, "Sair da equipe"],
    ["desfazer", equipe, "Desfazer equipe"],
  ])("%s leva a equipe da tela e recarrega a página, com a confirmação à vista", async (rota, lida, acao) => {
    await abrir(lida())
    aoPostar = () => ({ ok: true, status: 204, json: () => Promise.reject(new SyntaxError("vazio")) })
    await confirmar(acao, acao)
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/equipe"))
    expect(postados()).toEqual([[`/api/equipe/${rota}`, { equipe: "e-1" }]])
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: acao })).toHaveAttribute("aria-disabled", "true")
  })

  it("com a resposta da saída perdida, a releitura decide", async () => {
    await abrir(paraIntegrante())
    aoPostar = cair
    await confirmar("Sair da equipe", "Sair da equipe")
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent(SEM_RESPOSTA)
    expect(assign).not.toHaveBeenCalled()
    aoPostar = () => {
      servidor.equipe = null
      return cair()
    }
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sair da equipe" }))
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/equipe"))
  })

  it("a recusa fica na confirmação, que só libera Voltar depois da releitura", async () => {
    await abrir(equipe())
    const texto = "Para desfazer a equipe, encerre antes a participação dos colegas."
    let reler = () => {}
    const espera = new Promise<void>((r) => (reler = r))
    // A colega entra entre a conferência e o pedido.
    aoPostar = () => {
      servidor.equipe = formada()
      return resposta(409, { erro: texto, motivo: "equipe_com_colegas" })
    }
    fetchMock.mockImplementation(async (url, init) => {
      if (url === "/api/equipe" && !init?.method && postados().length > 0) await espera
      return atender(url, init)
    })
    await confirmar("Desfazer equipe", "Desfazer equipe")
    await waitFor(() => expect(lidas()).toBe(3))
    await clicar("Voltar")
    const dialogo = screen.getByRole("dialog")
    await act(async () => reler())
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(texto)
    await clicar("Voltar")
    expect(await screen.findByText("Equipe formada")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: "Pessoas" })).toHaveFocus())
  })
})

describe("a equipe mudou depois que a tela foi aberta", () => {
  it("quem saiu vê a tela sem equipe, com o motivo, e esquece os documentos da conta anterior", async () => {
    const queryClient = await abrir(formada())
    queryClient.setQueryData(["plans"], [{ id: "p1" }])
    usePlanStore.getState().hidratar({ ...planoPadrao("Da equipe"), id: "p1" })
    aoPostar = recusar(403, SO_REPRESENTANTE)
    servidor.equipe = null
    await clicar("Encerrar: Bruna Reis")
    await clicar("Encerrar participação")
    expect(await screen.findByText(SAIU)).toHaveRole("status")
    expect(botao("Criar equipe")).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(queryClient.getQueryData(["plans"])).toBeUndefined()
    expect(usePlanStore.getState().plano).toBeNull()
  })

  it("o texto por salvar da conta anterior não é descartado", async () => {
    const queryClient = await abrir(paraIntegrante())
    deixarTexto()
    servidor.equipe = null
    await act(() => queryClient.refetchQueries({ queryKey: ["equipe"] }))
    expect(await screen.findByText(SAIU)).toBeInTheDocument()
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("Horta Viva")
  })

  it("o texto ainda no campo em foco também não, quando a releitura mostra outra conta", async () => {
    const queryClient = await abrir(paraIntegrante())
    digitarSemSair()
    servidor.equipe = null
    await act(() => queryClient.refetchQueries({ queryKey: ["equipe"] }))
    expect(await screen.findByText(SAIU)).toBeInTheDocument()
    expect(textoGuardado()).toBe("Horta Viva")
  })

  it("quem deixou de representar perde os convites, e a tela diz por quê, com o foco", async () => {
    await abrir(equipe({ pessoas: [caio, bruna] }))
    aoPostar = recusar(403, SO_REPRESENTANTE)
    // Entre a conferência e o envio.
    const conferida = formada()
    let leituras = 0
    fetchMock.mockImplementation(async (url, init) => {
      if (url === "/api/equipe" && !init?.method) {
        const depois = { ...paraIntegrante(), pessoas: [{ ...caio, papel: "integrante" as const }, { ...bruna, papel: "representante" as const }] }
        servidor.equipe = leituras++ === 0 ? conferida : depois
      }
      return atender(url, init)
    })
    await userEvent.type(campo(), "nova@exemplo.com")
    await clicar("Convidar colega")
    const motivo = await screen.findByText("Bruna Reis agora representa a equipe.")
    await waitFor(() => expect(motivo).toHaveFocus())
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })

  it("uma aba antiga não convida para outra equipe", async () => {
    await abrir(equipe())
    servidor.equipe = equipe({ id: "e-2", startup: "Horta Viva" })
    await userEvent.type(campo(), "nova@exemplo.com")
    await clicar("Convidar colega")
    expect(await screen.findByRole("heading", { level: 1, name: "Equipe da Horta Viva" })).toBeInTheDocument()
    expect(screen.getByText(SAIU)).toBeInTheDocument()
    expect(postados()).toEqual([])
  })

  it.each([
    ["sair", paraIntegrante, "Sair da equipe", null, "Horta Viva"],
    ["desfazer", equipe, "Desfazer equipe", equipe({ id: "e-2", startup: "Boia Azul" }), "Boia Azul"],
  ])("%s em uma tela antiga não envia nada, e a tela diz por quê", async (_rota, lida, acao, atual, startup) => {
    await abrir(lida())
    servidor.equipe = atual
    await clicar(acao)
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: acao }))
    expect(await screen.findByText(SAIU)).toHaveRole("status")
    expect(screen.getByRole("heading", { level: 1, name: `Equipe da ${startup}` })).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(postados()).toEqual([])
    expect(assign).not.toHaveBeenCalled()
  })

  it("se a conferência falhar, nada é enviado", async () => {
    await abrir(paraIntegrante())
    fetchMock.mockImplementation(cair)
    await clicar("Sair da equipe")
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sair da equipe" }))
    expect(await aviso()).toHaveTextContent(SEM_RESPOSTA)
    expect(postados()).toEqual([])
  })

  it("ao voltar para a aba, a equipe é relida", async () => {
    await abrir(formada())
    servidor.equipe = equipe()
    act(() => void window.dispatchEvent(new Event("visibilitychange")))
    await waitFor(() => expect(screen.queryByText("Bruna Reis")).not.toBeInTheDocument())
  })
})

describe("convites", () => {
  it("convidar mostra a linha, limpa o campo e avisa", async () => {
    await abrir(equipe())
    aoPostar = () => resposta(201, convite("nova"))
    await userEvent.type(campo(), "nova@exemplo.com")
    await clicar("Convidar colega")
    expect(await within(secao("Convites")).findByText("nova@exemplo.com")).toBeInTheDocument()
    expect(campo()).toHaveValue("")
    expect(screen.getByText("Convite enviado.")).toHaveRole("status")
    expect(postados()).toEqual([["/api/equipe/convites", { email: "nova@exemplo.com" }]])
  })

  it.each([
    ["recusa da API", recusar(429, LIMITE), LIMITE],
    ["resposta perdida", cair, SEM_RESPOSTA],
  ])("com %s, o e-mail e a explicação ficam junto do campo, e a equipe é relida", async (_caso, falhar, texto) => {
    await abrir(equipe())
    aoPostar = falhar
    await userEvent.type(campo(), "nova@exemplo.com")
    const antes = lidas()
    await clicar("Convidar colega")
    await waitFor(() => expect(campo()).toHaveAccessibleDescription(texto))
    expect(campo()).toHaveValue("nova@exemplo.com")
    // A conferência antes do envio e a releitura depois da falha.
    expect(lidas()).toBe(antes + 2)
  })

  it("sem conexão, mantém o e-mail e avisa", async () => {
    await abrir(equipe())
    fetchMock.mockImplementation(cair)
    onlineManager.setOnline(false)
    await userEvent.type(campo(), "nova@exemplo.com")
    await clicar("Convidar colega")
    expect(await aviso()).toHaveTextContent(SEM_RESPOSTA)
    expect(campo()).toHaveValue("nova@exemplo.com")
  })

  it("se o e-mail não sair, a linha aparece como Não enviado e o endereço permanece", async () => {
    await abrir(equipe())
    aoPostar = () => resposta(201, convite("nova", { situacao: "nao-enviado" }))
    await userEvent.type(campo(), "nova@exemplo.com")
    await clicar("Convidar colega")
    expect(await aviso()).toHaveTextContent("O e-mail não saiu. Reenvie o convite.")
    expect(within(secao("Convites")).getByText("Não enviado")).toBeInTheDocument()
    expect(campo()).toHaveValue("nova@exemplo.com")
  })

  it("sem o envio configurado, o campo, Convidar e Reenviar ficam inativos, com o aviso junto do campo", async () => {
    await abrir(equipe({ emailConfigurado: false, convites: [convite("bruna")] }))
    expect(campo()).toHaveAccessibleDescription("O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso.")
    expect(campo()).toHaveAttribute("readonly")
    expect(botao("Convidar colega")).toHaveAttribute("aria-disabled", "true")
    expect(botao("Reenviar: bruna@exemplo.com")).toHaveAttribute("aria-disabled", "true")
    expect(botao("Cancelar: bruna@exemplo.com")).toBeEnabled()
  })

  it("reenviar e cancelar usam as rotas da equipe", async () => {
    await abrir(equipe({ convites: [convite("bruna")] }))
    aoPostar = (url) => resposta(200, convite("bruna", url.endsWith("/cancelar") ? { situacao: "cancelado", encerradoEm: "2026-12-25T15:00:00Z" } : {}))
    await clicar("Reenviar: bruna@exemplo.com")
    await screen.findByText("Convite enviado.")
    await clicar("Cancelar: bruna@exemplo.com")
    await clicar("Cancelar convite")
    expect(await screen.findByText("Cancelado em 25 de dezembro de 2026")).toBeInTheDocument()
    expect(postados().map(([url]) => url)).toEqual(["/api/equipe/convites/bruna/reenviar", "/api/equipe/convites/bruna/cancelar"])
  })

  it("com a sessão expirada, oferece a entrada e mantém o e-mail", async () => {
    await abrir(equipe())
    expirarSessao()
    fetchMock.mockImplementation(async () => resposta(401))
    await userEvent.type(campo(), "nova@exemplo.com")
    await clicar("Convidar colega")
    expect(within(await aviso()).getByRole("link", { name: "Entrar em outra aba" })).toBeInTheDocument()
    expect(campo()).toHaveValue("nova@exemplo.com")
  })
})

describe("página", () => {
  it("no app com servidor, lê a equipe da API", async () => {
    servidor.equipe = equipe()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EquipePage />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole("heading", { name: "Pessoas" })).toBeInTheDocument()
  })
})
