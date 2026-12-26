import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DocumentosDaApi } from "@/features/documentos/components/DocumentosDaApi"
import { prazoPorExtenso } from "@/features/documentos/components/TelaDocumentos"
import { ordemDoIvo, type Situacao } from "@/features/documentos/tipos"
import { comToken, pedidoDeDocumentos, responderDocumento, responderDocumentos, responderLista, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

const json = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo })
const plano = (id: string, nome: string) => ({ id, nome, atualizadoEm: "2026-12-20T12:00:00.000Z" })
const MARE = plano("p1", "Maré Clara")
const ESCOLAS = plano("p2", "Maré para escolas")
let planos: object[] | null
let jornada: () => unknown

beforeEach(async () => {
  vi.stubGlobal(
    "fetch",
    comToken((url) => {
      if (url === "/api/jornada") return jornada()
      if (url === "/api/plans") return planos ? json(planos) : json({}, 503)
      throw new Error(`Pedido inesperado: ${url}`)
    }),
  )
  responderToken(200)
  await renovarToken()
  responderDocumento()
  planos = [MARE, ESCOLAS]
  jornada = () => json({ jornada: { perfil: { nome: "Marina Lopes" }, trilha: null }, nomeSugerido: null, equipe: null })
})
afterEach(() => vi.unstubAllGlobals())

async function abrir() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <DocumentosDaApi />
    </QueryClientProvider>,
  )
  await vi.waitFor(() => expect(screen.queryByText("Carregando documentos")).not.toBeInTheDocument())
}
const cartao = (nome = "Plano de Negócios") => within(screen.getByRole("heading", { name: nome }).closest("article")!)
const acoes = (nome?: string) => cartao(nome).queryAllByRole("link").map((l) => [l.getAttribute("aria-label"), l.getAttribute("href")])
const fala = () => screen.getByText("Ivo Criativo").parentElement
const rascunhos = () => within(screen.getByRole("heading", { name: "Rascunhos" }).closest("section")!)

describe("regras de Meus documentos", () => {
  const documento = (situacao: Situacao, prazo: string | null = null) => ({ tipo: "plano" as const, situacao, prazo })

  it("o Ivo indica o ajuste de prazo mais próximo, depois o que está em preenchimento e o que não começou", () => {
    const [tarde, cedo] = [documento("ajustes", "2027-02-01"), documento("ajustes", "2027-01-15")]
    const [aberto, novo] = [documento("em-preenchimento"), documento("nao-iniciado")]
    expect(ordemDoIvo([novo, aberto, tarde, cedo])).toBe(cedo)
    expect(ordemDoIvo([novo, aberto, documento("aceito")])).toBe(aberto)
    expect(ordemDoIvo([documento("em-avaliacao"), novo])).toBe(novo)
    expect(ordemDoIvo([documento("em-avaliacao"), documento("aceito")])).toBeNull()
  })

  it("o prazo por extenso muda depois da data, e não nela", () => {
    expect(prazoPorExtenso("2027-01-15", "2027-01-15")).toBe("Ajustes até 15 de janeiro de 2027")
    expect(prazoPorExtenso("2027-01-15", "2027-01-16")).toBe("O prazo era 15 de janeiro de 2027")
  })
})

describe("Meus documentos na API", () => {
  it.each([
    ["ajustes", "Ajustes solicitados", "Ver parecer", "/documentos/plano/parecer"],
    ["em-avaliacao", "Em avaliação", "Abrir", "/planos/p1/relatorio"],
    ["aceito", "Aceito", "Ver documento", "/documentos/plano/parecer"],
  ])("%s: a situação, a ação da vez e o outro plano como rascunho, sem situação", async (situacao, texto, acao, href) => {
    responderDocumento({ situacao, planoId: "p1", prazo: situacao === "ajustes" ? "2099-01-15" : null })
    await abrir()
    expect(cartao().getByText(texto)).toBeInTheDocument()
    expect(cartao().getByText("Maré Clara")).toBeInTheDocument()
    expect(acoes()).toEqual([[`${acao}: Plano de Negócios`, href]])
    expect(rascunhos().getByRole("link", { name: "Abrir: Maré para escolas" })).toHaveAttribute("href", "/planos/p2/capa")
    expect(rascunhos().queryByText("Maré Clara")).not.toBeInTheDocument()
    for (const etiqueta of ["Em preenchimento", texto]) expect(rascunhos().queryByText(etiqueta)).not.toBeInTheDocument()
  })

  it("a Lista de Compras aguarda o mentor, sem ação e sem dizer quantos itens tem", async () => {
    await abrir()
    expect(cartao("Lista de Compras").getByText("Aguardando o mentor")).toBeInTheDocument()
    expect(acoes("Lista de Compras")).toEqual([])
  })

  it("a Lista de Compras recebida traz a data e a ação", async () => {
    responderLista("2027-01-05T15:00:00.000Z")
    await abrir()
    for (const texto of ["Recebida", "Enviada em 5 de janeiro de 2027"]) expect(cartao("Lista de Compras").getByText(texto)).toBeInTheDocument()
    expect(acoes("Lista de Compras")).toEqual([["Ver lista: Lista de Compras", "/documentos/lista"]])
  })

  it("sem a leitura, a Lista de Compras não aparece como se aguardasse o mentor", async () => {
    pedidoDeDocumentos.mockImplementation(async () => json({}, 503))
    await abrir()
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar a situação dos documentos.")
    expect(screen.queryByText("Aguardando o mentor")).not.toBeInTheDocument()
  })

  it("o prazo aparece no cartão e na fala, e continua depois da data", async () => {
    responderDocumento({ situacao: "ajustes", planoId: "p1", prazo: "2026-01-15" })
    await abrir()
    expect(cartao().getByText("O prazo era 15 de janeiro de 2026")).toBeInTheDocument()
    expect(fala()).toHaveTextContent("Marina, o parecer do seu Plano de Negócios chegou. Vale começar por ele, porque o prazo dos ajustes era 15 de janeiro de 2026.")
  })

  it("com um só plano ainda não enviado, dá para continuar ou enviar", async () => {
    planos = [MARE]
    await abrir()
    expect(cartao().getByText("Em preenchimento")).toBeInTheDocument()
    expect(acoes()).toEqual([
      ["Continuar: Plano de Negócios", "/planos/p1/capa"],
      ["Enviar ao mentor: Plano de Negócios", "/documentos/plano/enviar"],
    ])
    expect(fala()).toHaveTextContent("Marina, o seu Plano de Negócios está em preenchimento. Vale continuar de onde você parou.")
  })

  it("com mais de um e nenhum enviado, a escolha fica para o envio", async () => {
    await abrir()
    expect(acoes()).toEqual([["Enviar ao mentor: Plano de Negócios", "/documentos/plano/enviar"]])
    expect(rascunhos().getByText("Ao enviar, você escolhe qual deles segue na jornada.")).toBeInTheDocument()
    expect(rascunhos().getAllByRole("link")).toHaveLength(2)
  })

  it.each([
    ["nao-iniciado", "Não iniciado", "Começar", ""],
    ["em-preenchimento", "Em preenchimento", "Continuar", ""],
    ["em-avaliacao", "Em avaliação", "Abrir", "/relatorio"],
    ["ajustes", "Ajustes solicitados", "Ver parecer", "/parecer"],
    ["aceito", "Aceito", "Ver documento", "/parecer"],
  ])("%s: os dois documentos de texto têm cartão próprio, com o envio durante o preenchimento", async (situacao, texto, acao, fim) => {
    responderDocumentos({ tipo: "requisitos", situacao }, { tipo: "levantamento", situacao })
    await abrir()
    expect(screen.getAllByRole("article")).toHaveLength(4)
    for (const [nome, tipo] of [["Documento de Requisitos", "requisitos"], ["Levantamento Técnico", "levantamento"]]) {
      expect(cartao(nome).getByText(texto)).toBeInTheDocument()
      const envio = situacao === "em-preenchimento" ? [[`Enviar ao mentor: ${nome}`, `/documentos/${tipo}/enviar`]] : []
      expect(acoes(nome)).toEqual([[`${acao}: ${nome}`, `/documentos/${tipo}${fim}`], ...envio])
    }
  })

  it("a fala segue a prioridade entre os três", async () => {
    responderDocumentos({ situacao: "aceito", planoId: "p1" }, { tipo: "requisitos", situacao: "em-preenchimento" }, { tipo: "levantamento", situacao: "ajustes", prazo: "2099-01-15" })
    await abrir()
    expect(fala()).toHaveTextContent("Marina, o parecer do seu Levantamento Técnico chegou. Vale começar por ele, porque os ajustes têm prazo até 15 de janeiro de 2099.")
  })

  it("sem os planos, os outros dois documentos continuam à mão, e a nova tentativa traz o cartão", async () => {
    planos = null
    await abrir()
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar os planos.")
    expect(screen.queryByRole("heading", { name: "Plano de Negócios" })).not.toBeInTheDocument()
    expect(acoes("Documento de Requisitos")).toEqual([["Começar: Documento de Requisitos", "/documentos/requisitos"]])
    expect(acoes("Levantamento Técnico")).toEqual([["Começar: Levantamento Técnico", "/documentos/levantamento"]])
    // Sem conhecer os três, a prioridade poderia ser outra.
    expect(screen.queryByText("Ivo Criativo")).not.toBeInTheDocument()
    planos = [MARE]
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    expect(await screen.findByRole("heading", { name: "Plano de Negócios" })).toBeInTheDocument()
    expect(screen.getByText("Ivo Criativo")).toBeInTheDocument()
  })

  it("sem a situação e sem planos, a falha aparece com o cartão do plano", async () => {
    pedidoDeDocumentos.mockImplementation(async () => json({}, 503))
    planos = []
    await abrir()
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar a situação dos documentos.")
    expect(cartao().getByRole("button", { name: "Começar" })).toBeInTheDocument()
  })

  it("tudo em dia: a fala leva ao mapa", async () => {
    responderDocumentos({ situacao: "aceito", planoId: "p1" }, { tipo: "requisitos", situacao: "aceito" }, { tipo: "levantamento", situacao: "em-avaliacao" })
    await abrir()
    expect(fala()).toHaveTextContent("Seus documentos estão em dia. Enquanto isso, você pode rever o mapa da jornada.")
  })

  it("sem a situação, os planos continuam à mão, e a nova tentativa a traz", async () => {
    pedidoDeDocumentos.mockImplementation(async () => json({}, 503))
    await abrir()
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar a situação dos documentos.")
    expect(screen.getByRole("link", { name: "Abrir: Maré Clara" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Rascunhos" })).not.toBeInTheDocument()
    expect(screen.queryByText("Ivo Criativo")).not.toBeInTheDocument()
    responderDocumento({ situacao: "em-avaliacao", planoId: "p1" })
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    expect(await screen.findByText("Em avaliação")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("a falta do nome não impede a fala", async () => {
    jornada = () => json({}, 503)
    planos = [MARE]
    await abrir()
    expect(fala()).toHaveTextContent("O seu Plano de Negócios está em preenchimento.")
  })
})
