import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { nomesDocumento, type Parecer, type TipoDocumento } from "@/features/documentos/tipos"
import { SECOES } from "@/features/documentos/secoes"
import { AvaliacoesDaApi } from "@/features/mentor/components/AvaliacoesDaApi"
import { AvaliarDaApi } from "@/features/mentor/components/AvaliarDaApi"
import { TelaStartupsMentor } from "@/features/mentor/components/TelaStartupsMentor"
import { ordenarAvaliacoes } from "@/features/mentor/avaliacoes"
import type { DocumentoDoMentor, StartupDoMentor } from "@/features/mentor/cliente-mentor"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { descartarRascunhos } from "@/features/mentor/rascunhos"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))
vi.mock("@/features/plano/components/Relatorio", () => ({ Relatorio: ({ leitura }: { leitura: { capa: { empresa: string } } }) => <p>Relatório de {leitura.capa.empresa}</p> }))

const EM_DIAS = (dias: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza" }).format(Date.now() + dias * 86_400_000)

type Documento = StartupDoMentor["documentos"][number]
const startup = (nome: string, documento: Partial<Documento>): StartupDoMentor => ({
  id: nome.toLowerCase(),
  nome,
  listaEnviadaEm: null,
  documentos: [{ tipo: "plano", situacao: "nao-iniciado", enviadoEm: null, prazo: null, ...documento }],
})
const STARTUPS = [
  startup("Aceita", { situacao: "aceito", enviadoEm: "2026-12-01T12:00:00.000Z" }),
  startup("Ajuste depois", { situacao: "ajustes", enviadoEm: "2026-12-02T12:00:00.000Z", prazo: "2027-02-01" }),
  startup("Ajuste antes", { situacao: "ajustes", enviadoEm: "2026-12-03T12:00:00.000Z", prazo: "2027-01-15" }),
  startup("Nova", { situacao: "em-avaliacao", enviadoEm: "2026-12-10T12:00:00.000Z" }),
  startup("Antiga", { situacao: "em-avaliacao", enviadoEm: "2026-12-05T12:00:00.000Z" }),
  startup("Rascunho", { situacao: "em-preenchimento" }),
  startup("Sem plano", {}),
]

const PARECER: Parecer = { id: "p1", resultado: "ajustes", orientacao: "Detalhe <b>o preço</b>\nda boia.", prazo: EM_DIAS(10), autoria: "Helena Prado", data: "2026-12-20T12:00:00.000Z" }
const conteudo = { ...planoPadrao("Maré"), capa: { ...planoPadrao("Maré").capa, empresa: "Maré Clara" } }
const EM_AVALIACAO: DocumentoDoMentor = { startup: "Maré Clara", situacao: "em-avaliacao", enviadoEm: "2026-12-21T12:00:00.000Z", envioId: "e1", pareceres: [], conteudo }
const AJUSTES: DocumentoDoMentor = { ...EM_AVALIACAO, situacao: "ajustes", pareceres: [PARECER], conteudo: null }
const ACEITO: DocumentoDoMentor = { ...EM_AVALIACAO, situacao: "aceito", pareceres: [{ ...PARECER, id: "p2", resultado: "aceito", orientacao: "Pode seguir.", prazo: null }, PARECER] }

const json = (corpo: unknown, status = 200, headers: Record<string, string> = {}) => ({ ok: status < 400, status, headers: new Headers(headers), json: async () => corpo })
let documento: DocumentoDoMentor
let ler: () => unknown
let registrar: () => unknown
let tipo: TipoDocumento
const urlDoDocumento = () => `/api/mentor/startups/mare/documentos/${tipo}`
const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<unknown> => {
  if (url === "/api/mentor/startups") return ler()
  if (url === `${urlDoDocumento()}/pareceres` && init?.method === "POST") return registrar()
  if (url === urlDoDocumento()) return ler()
  throw new Error(`Pedido inesperado: ${url}`)
})
const registros = () => fetchMock.mock.calls.filter(([url]) => url.endsWith("/pareceres")).map(([, init]) => init as { headers: Record<string, string>; body: string })
const chaves = () => new Set(registros().map(({ headers }) => headers["idempotency-key"]))

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(fetchMock as never))
  responderToken(200)
  await renovarToken()
  fetchMock.mockClear()
  push.mockClear()
  documento = EM_AVALIACAO
  tipo = "plano"
  ler = () => json(documento)
  registrar = () => json(AJUSTES, 201)
})
afterEach(() => {
  descartarRascunhos()
  vi.unstubAllGlobals()
})

const abrir = (tela: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>{tela}</QueryClientProvider>)
const avaliar = async (situacao = documento) => {
  documento = situacao
  abrir(<AvaliarDaApi startup="mare" tipo={tipo} />)
  await screen.findByRole("heading", { level: 1, name: nomesDocumento[tipo] })
}
const botao = (name: string) => screen.getByRole("button", { name })
const orientacao = () => screen.getByRole("textbox", { name: "Orientação para a startup" })
const prazo = () => screen.getByLabelText("Prazo para os ajustes")

async function preencherAjustes() {
  await userEvent.click(screen.getByRole("radio", { name: "Ajustes solicitados" }))
  await userEvent.type(orientacao(), "Rever o preço")
  await userEvent.type(prazo(), EM_DIAS(5))
}

describe("lista de avaliações", () => {
  it("vêm os que aguardam, do envio mais antigo ao mais novo, os ajustes pelo prazo e os aceitos", () => {
    expect(ordenarAvaliacoes(STARTUPS).map((a) => a.nome)).toEqual(["Antiga", "Nova", "Ajuste antes", "Ajuste depois", "Aceita"])
  })

  it("cada documento traz a situação, a data e a ação", async () => {
    ler = () => json({ startups: STARTUPS })
    abrir(<AvaliacoesDaApi />)
    const antiga = (await screen.findByText("Antiga")).closest("li")!
    expect(within(antiga).getByText("Enviado em 5 de dezembro de 2026")).toBeInTheDocument()
    expect(within(antiga).getByRole("link", { name: "Avaliar: Plano de Negócios, Antiga" })).toHaveAttribute("href", "/mentor/antiga/plano")
    const ajuste = screen.getByText("Ajuste antes").closest("li")!
    expect(within(ajuste).getByText("Prazo da startup: 15 de janeiro de 2027")).toBeInTheDocument()
    expect(within(ajuste).getByRole("link", { name: "Ver parecer: Plano de Negócios, Ajuste antes" })).toBeInTheDocument()
    expect(screen.queryByText("Rascunho")).not.toBeInTheDocument()
  })

  it("sem documentos, explica; a falha de leitura é outra mensagem", async () => {
    ler = () => json({ startups: [STARTUPS[5]] })
    abrir(<AvaliacoesDaApi />)
    expect(await screen.findByText("Nenhum documento aguarda o seu parecer agora.")).toBeInTheDocument()
    cleanup()
    ler = () => json({}, 503)
    abrir(<AvaliacoesDaApi />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar as suas avaliações.")
    expect(screen.queryByText("Nenhum documento aguarda o seu parecer agora.")).not.toBeInTheDocument()
  })

  it("Startups mostra as cinco situações, com o prazo e a mesma ação depois do envio", () => {
    abrir(<TelaStartupsMentor startups={STARTUPS} />)
    const cartao = (nome: string) => within(screen.getByRole("heading", { level: 2, name: nome }).closest("li")!)
    for (const [nome, situacao, acao] of [
      ["Nova", "Em avaliação", "Avaliar"],
      ["Ajuste antes", "Ajustes solicitados", "Ver parecer"],
      ["Aceita", "Aceito", "Ver parecer"],
    ]) {
      expect(cartao(nome).getByText(situacao)).toBeInTheDocument()
      expect(cartao(nome).getByRole("link", { name: `${acao}: Plano de Negócios, ${nome}` })).toBeInTheDocument()
    }
    expect(cartao("Ajuste antes").getByText("Prazo da startup: 15 de janeiro de 2027")).toBeInTheDocument()
    for (const [nome, situacao] of [
      ["Rascunho", "Em preenchimento"],
      ["Sem plano", "Não iniciado"],
    ]) {
      expect(cartao(nome).getByText(situacao)).toBeInTheDocument()
      expect(cartao(nome).queryByRole("link", { name: /Plano de Negócios/ })).not.toBeInTheDocument()
    }
  })
})

describe("documentos de texto", () => {
  const secoes = { ...Object.fromEntries(SECOES.levantamento.map(({ campo }) => [campo, `Texto de ${campo}`])), contexto: "Hoje, <b>à mão</b>\ne uma vez ao dia." }

  it("mostra as seis seções na ordem, com o texto como foi escrito, e registra o parecer no endereço do documento", async () => {
    tipo = "levantamento"
    await avaliar({ ...EM_AVALIACAO, conteudo: { secoes, atualizadoEm: "2026-12-21T12:00:00.000Z" } })
    const titulos = screen.getAllByRole("heading", { level: 2 }).map((titulo) => titulo.textContent)
    expect(titulos.slice(0, 6)).toEqual(SECOES.levantamento.map(({ titulo }) => titulo))
    expect(screen.getByText(/Hoje, <b>à mão<\/b>/)).toHaveClass("whitespace-pre-line")
    expect(screen.queryByRole("textbox", { name: "Contexto" })).not.toBeInTheDocument()
    await preencherAjustes()
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/mentor"))
    expect(registros()).toHaveLength(1)
  })

  it("com ajustes pedidos, o texto não aparece", async () => {
    tipo = "levantamento"
    await avaliar(AJUSTES)
    expect(screen.queryByRole("heading", { name: "Contexto" })).not.toBeInTheDocument()
    expect(botao("Corrigir parecer")).toBeInTheDocument()
  })
})

describe("avaliar um documento", () => {
  it("mostra a versão enviada e registra os ajustes com o envio lido", async () => {
    await avaliar()
    expect(screen.getByText("Relatório de Maré Clara")).toBeInTheDocument()
    expect(screen.queryByLabelText("Prazo para os ajustes")).not.toBeInTheDocument()
    await preencherAjustes()
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/mentor"))
    expect(JSON.parse(registros()[0].body)).toEqual({ resultado: "ajustes", orientacao: "Rever o preço", prazo: EM_DIAS(5), envioId: "e1", parecerVisto: null })
  })

  it("no aceite, o prazo não aparece nem é enviado", async () => {
    await avaliar()
    await preencherAjustes()
    await userEvent.click(screen.getByRole("radio", { name: "Aceito" }))
    expect(screen.queryByLabelText("Prazo para os ajustes")).not.toBeInTheDocument()
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(JSON.parse(registros()[0].body)).toMatchObject({ resultado: "aceito", prazo: null })
  })

  it("os erros ficam nos campos, sem pedido ao servidor", async () => {
    await avaliar()
    await userEvent.click(botao("Enviar parecer"))
    expect(screen.getByText("Escolha o resultado.")).toBeInTheDocument()
    expect(screen.getByText("Escreva a orientação para a startup.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Ajustes solicitados" }))
    await userEvent.click(orientacao())
    await userEvent.paste("a".repeat(5001))
    await userEvent.click(botao("Enviar parecer"))
    expect(screen.getByText("Use até 5.000 caracteres na orientação.")).toBeInTheDocument()
    expect(screen.getByText("Informe o prazo dos ajustes.")).toBeInTheDocument()
    await userEvent.type(prazo(), EM_DIAS(-1))
    await userEvent.click(botao("Enviar parecer"))
    expect(screen.getByText("Escolha uma data a partir de hoje.")).toBeInTheDocument()
    expect(registros()).toEqual([])
  })

  it("com ajustes pedidos, não há conteúdo nem aceite: só o histórico e a correção", async () => {
    await avaliar(AJUSTES)
    expect(screen.queryByText(/^Relatório de/)).not.toBeInTheDocument()
    // A orientação é texto: a marcação aparece como foi escrita.
    expect(screen.getByText(/Detalhe <b>o preço<\/b>/)).toHaveClass("whitespace-pre-line")
    expect(screen.getByText("Parecer de Helena Prado, da mentoria, em 20 de dezembro de 2026")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()

    await userEvent.click(botao("Corrigir parecer"))
    expect(screen.getByRole("heading", { name: "Corrigir parecer do Plano de Negócios" })).toHaveFocus()
    expect(screen.getByText("O aceite fica disponível depois do novo envio.")).toBeInTheDocument()
    expect(screen.queryByRole("radio")).not.toBeInTheDocument()
    expect(orientacao()).toHaveValue(PARECER.orientacao)
    expect(prazo()).toHaveValue(PARECER.prazo)
    await userEvent.clear(orientacao())
    await userEvent.type(orientacao(), "Só o preço")
    await userEvent.click(botao("Enviar correção"))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(JSON.parse(registros()[0].body)).toEqual({ resultado: "ajustes", orientacao: "Só o preço", prazo: PARECER.prazo, envioId: "e1", parecerVisto: "p1" })
  })

  it("aceito: o conteúdo continua, e Reabrir documento pede os ajustes", async () => {
    await avaliar(ACEITO)
    expect(screen.getByText("Relatório de Maré Clara")).toBeInTheDocument()
    const historico = within(screen.getByRole("region", { name: "Histórico de pareceres" }))
    expect(historico.getAllByRole("article").map((a) => a.textContent)).toEqual([expect.stringContaining("Pode seguir."), expect.stringContaining("Detalhe")])
    await userEvent.click(botao("Reabrir documento"))
    expect(screen.getByText("A edição volta a ficar aberta para a startup, e a fase deixa de constar como concluída até o novo aceite.")).toBeInTheDocument()
    expect(orientacao()).toHaveValue("")
    await userEvent.type(orientacao(), "Rever o custo")
    await userEvent.type(prazo(), EM_DIAS(3))
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(JSON.parse(registros()[0].body)).toMatchObject({ resultado: "ajustes", parecerVisto: "p2" })
  })

  it("Cancelar fecha a correção e devolve o foco à ação", async () => {
    await avaliar(AJUSTES)
    await userEvent.click(botao("Corrigir parecer"))
    await userEvent.click(botao("Cancelar"))
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(botao("Corrigir parecer")).toHaveFocus()
  })

  it("sem resposta, mantém o que foi digitado e repete com a mesma chave", async () => {
    registrar = () => Promise.reject(new TypeError("Failed to fetch"))
    await avaliar()
    await preencherAjustes()
    await userEvent.click(botao("Enviar parecer"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível confirmar o parecer. Confira a conexão e tente novamente.")
    expect(orientacao()).toHaveValue("Rever o preço")
    expect(prazo()).toHaveValue(EM_DIAS(5))
    registrar = () => json(AJUSTES, 201)
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(chaves().size).toBe(1)
  })

  it("se outro parecer chegou antes, mostra o histórico e mantém o texto", async () => {
    registrar = () => {
      documento = AJUSTES
      return json({ erro: "Este documento já recebeu outro parecer. Confira o histórico.", motivo: "parecer_alterado" }, 409)
    }
    await avaliar()
    await preencherAjustes()
    await userEvent.click(botao("Enviar parecer"))
    expect(await screen.findByRole("alert")).toHaveTextContent("Este documento já recebeu outro parecer. Confira o histórico.")
    expect(screen.getByText(/Detalhe <b>/)).toBeInTheDocument()
    expect(orientacao()).toHaveValue("Rever o preço")
    registrar = () => json(AJUSTES, 201)
    await userEvent.click(botao("Enviar correção"))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(JSON.parse(registros()[1].body).parecerVisto).toBe("p1")
    expect(chaves().size).toBe(2)
  })

  it("se um aceite em curso encontra ajustes já pedidos, o aceite sai do formulário", async () => {
    registrar = () => {
      documento = AJUSTES
      return json({ erro: "Este documento já recebeu outro parecer. Confira o histórico.", motivo: "parecer_alterado" }, 409)
    }
    await avaliar()
    await userEvent.click(screen.getByRole("radio", { name: "Aceito" }))
    await userEvent.type(orientacao(), "Pode seguir")
    await userEvent.click(botao("Enviar parecer"))
    expect(await screen.findByText("O aceite fica disponível depois do novo envio.")).toBeInTheDocument()
    expect(orientacao()).toHaveValue("Pode seguir")
    await userEvent.click(botao("Enviar correção"))
    expect(await screen.findByText("Informe o prazo dos ajustes.")).toBeInTheDocument()
    expect(registros()).toHaveLength(1)
  })

  it("se a startup enviou de novo, relê o conteúdo e mantém o texto", async () => {
    registrar = () => {
      documento = { ...EM_AVALIACAO, envioId: "e2", conteudo: { ...conteudo, capa: { ...conteudo.capa, empresa: "Maré Nova" } } }
      return json({ erro: "A startup enviou o documento de novo. Leia o texto atual antes de avaliar.", motivo: "documento_alterado" }, 409)
    }
    await avaliar()
    await preencherAjustes()
    await userEvent.click(botao("Enviar parecer"))
    expect(await screen.findByText("Relatório de Maré Nova")).toBeInTheDocument()
    expect(screen.getByRole("alert")).toHaveTextContent("A startup enviou o documento de novo. Leia o texto atual antes de avaliar.")
    expect(orientacao()).toHaveValue("Rever o preço")
    registrar = () => json(AJUSTES, 201)
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(JSON.parse(registros()[1].body).envioId).toBe("e2")
  })

  const fechar = () => {
    const evento = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(evento)
    return evento.defaultPrevented
  }

  it("o parecer por enviar continua ao ir a outra tela e voltar, e fechar a página pede confirmação até o envio", async () => {
    await avaliar()
    expect(fechar()).toBe(false)
    await preencherAjustes()
    cleanup()
    // Em outra tela, o texto ainda está só na memória.
    expect(fechar()).toBe(true)
    await avaliar()
    expect(screen.getByRole("radio", { name: "Ajustes solicitados" })).toBeChecked()
    expect(orientacao()).toHaveValue("Rever o preço")
    expect(prazo()).toHaveValue(EM_DIAS(5))
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(fechar()).toBe(false)
    cleanup()
    await avaliar()
    expect(orientacao()).toHaveValue("")
  })

  it("o parecer por enviar de uma startup não aparece em outra", async () => {
    await avaliar()
    await preencherAjustes()
    cleanup()
    fetchMock.mockImplementationOnce(async () => json(EM_AVALIACAO))
    abrir(<AvaliarDaApi startup="outra" tipo="plano" />)
    expect(await screen.findByRole("textbox", { name: "Orientação para a startup" })).toHaveValue("")
  })

  it("uma correção por enviar reabre com o texto, e Cancelar a descarta", async () => {
    await avaliar(AJUSTES)
    await userEvent.click(botao("Corrigir parecer"))
    // Só abrir, sem escrever, não deixa nada por enviar.
    expect(fechar()).toBe(false)
    await userEvent.type(orientacao(), " E o prazo.")
    cleanup()
    await avaliar(AJUSTES)
    expect(orientacao()).toHaveValue(`${PARECER.orientacao} E o prazo.`)
    await userEvent.click(botao("Cancelar"))
    expect(fechar()).toBe(false)
    await userEvent.click(botao("Corrigir parecer"))
    expect(orientacao()).toHaveValue(PARECER.orientacao)
  })

  it("a recusa de um campo aparece junto dele", async () => {
    registrar = () => json({ erro: "Escolha uma data a partir de hoje.", campo: "prazo" }, 400)
    await avaliar()
    await preencherAjustes()
    await userEvent.click(botao("Enviar parecer"))
    expect(await screen.findByText("Escolha uma data a partir de hoje.")).toHaveAttribute("id", "campo-prazo-erro")
    expect(prazo()).toHaveAttribute("aria-invalid", "true")
  })

  it("sem vínculo, na leitura ou no registro, a tela diz e leva a Avaliações", async () => {
    ler = () => json({ erro: "Sua conta não tem acesso a esta startup." }, 403)
    abrir(<AvaliarDaApi startup="mare" tipo="plano" />)
    expect(await screen.findByText("Sua conta não tem acesso a esta startup.")).toBeInTheDocument()
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Avaliações" })).toHaveAttribute("href", "/mentor")
    cleanup()

    ler = () => json(EM_AVALIACAO)
    registrar = () => {
      ler = () => json({ erro: "Sua conta não tem acesso a esta startup." }, 403)
      return json({ erro: "Sua conta não tem acesso a esta startup." }, 403)
    }
    await avaliar()
    await preencherAjustes()
    await userEvent.click(botao("Enviar parecer"))
    await waitFor(() => expect(screen.queryByText("Relatório de Maré Clara")).not.toBeInTheDocument())
    expect(screen.getByText("Sua conta não tem acesso a esta startup.")).toBeInTheDocument()
  })

  it("a falha de leitura oferece nova tentativa", async () => {
    ler = () => json({}, 503)
    abrir(<AvaliarDaApi startup="mare" tipo="plano" />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar o documento.")
    ler = () => json(documento)
    await userEvent.click(botao("Tentar novamente"))
    expect(await screen.findByText("Relatório de Maré Clara")).toBeInTheDocument()
  })

  it("antes do envio, diz que o documento ainda não chegou", async () => {
    await avaliar({ ...EM_AVALIACAO, situacao: "em-preenchimento", enviadoEm: null, envioId: null, conteudo: null })
    expect(screen.getByText("Este documento ainda não foi enviado para avaliação.")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })
})
