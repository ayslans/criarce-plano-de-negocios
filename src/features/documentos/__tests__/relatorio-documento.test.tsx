import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { RelatorioDaApi } from "@/features/documentos/components/RelatorioDaApi"
import { RelatorioDocumento } from "@/features/documentos/components/RelatorioDocumento"
import { SECOES } from "@/features/documentos/secoes"
import { comToken, responderDocumento, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { editarTexto, mudarSecao, receberLeitura, useTextosStore } from "@/stores/useTextosStore"

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const PREENCHIDAS = Object.fromEntries(SECOES.requisitos.map(({ campo }) => [campo, `Texto de ${campo}`]))
const comQuery = (tela: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>{tela}</QueryClientProvider>)
afterEach(() => vi.restoreAllMocks())

describe("relatório de um documento", () => {
  const mostrar = (secoes: Record<string, string>) =>
    comQuery(<RelatorioDocumento tipo="requisitos" startup="Maré Clara" atualizadoEm="2027-01-05T12:00:00.000Z" secoes={secoes} />)

  it("traz a capa e as seis seções numeradas, com as quebras de linha, sem o Ivo", () => {
    mostrar({ ...PREENCHIDAS, objetivos: "Avisar <b>cedo</b>\ne sempre." })
    expect(screen.getByRole("heading", { level: 1, name: "Maré Clara" })).toBeInTheDocument()
    expect(screen.getByText("Documento de Requisitos")).toBeInTheDocument()
    expect(screen.getByText("Atualizado em 05/01/2027")).toBeInTheDocument()
    expect(screen.queryByText(/impulsiona/)).not.toBeInTheDocument()
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(SECOES.requisitos.map(({ titulo }, i) => `${i + 1}. ${titulo}`))
    expect(screen.getByText(/Avisar <b>cedo<\/b>/)).toHaveClass("whitespace-pre-line")
    expect(screen.queryByText("Ivo Criativo")).not.toBeInTheDocument()
    expect(screen.queryByText("Falta preencher")).not.toBeInTheDocument()
  })

  it("a seção vazia mostra Não preenchido, e a lista do que falta só aparece na tela", () => {
    mostrar({ ...PREENCHIDAS, entregas: " \n", aprovacao: "" })
    expect(screen.getAllByText("Não preenchido")).toHaveLength(2)
    const faltas = screen.getByRole("region", { name: "Falta preencher" })
    expect(faltas).toHaveClass("print:hidden")
    expect(within(faltas).getAllByRole("link").map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Entregas", "/documentos/requisitos#entregas"],
      ["Aprovação", "/documentos/requisitos#aprovacao"],
    ])
  })

  it("Imprimir ou salvar PDF abre a impressão do navegador", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined)
    mostrar(PREENCHIDAS)
    await userEvent.click(screen.getByRole("button", { name: "Imprimir ou salvar PDF" }))
    expect(print).toHaveBeenCalledTimes(1)
  })
})

describe("relatório na API", () => {
  const json = (corpo: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => corpo })
  const DOC = "00000000-0000-4000-8000-000000000001"
  let numero: number
  let secoes: Record<string, string>
  let gravar: () => unknown
  const lido = () => ({ tipo: "requisitos", versao: numero > 0 ? `${DOC}.${numero}` : null, atualizadoEm: numero > 0 ? "2027-01-05T12:00:00.000Z" : null, secoes })
  const pedidos = vi.fn(async (url: string, init?: RequestInit): Promise<unknown> => {
    if (url === "/api/jornada") return json({ jornada: { perfil: { nome: "Marina Lopes", startup: "Maré Clara" }, trilha: null }, nomeSugerido: null, equipe: null })
    if (init?.method === "PATCH") return gravar()
    if (url === "/api/documentos/requisitos") return json(lido())
    throw new Error(`Pedido inesperado: ${url}`)
  })
  const abrir = () => comQuery(<RelatorioDaApi tipo="requisitos" />)

  beforeEach(async () => {
    vi.stubGlobal("fetch", comToken(pedidos as never))
    responderToken(200)
    responderDocumento({ tipo: "requisitos", situacao: "em-preenchimento" })
    await renovarToken()
    pedidos.mockClear()
    replace.mockClear()
    useTextosStore.setState(useTextosStore.getInitialState())
    numero = 3
    secoes = PREENCHIDAS
    gravar = () => {
      numero++
      secoes = { ...secoes, objetivos: "Só nesta aba" }
      return json(lido())
    }
  })
  afterEach(() => vi.unstubAllGlobals())

  it("traz o texto salvo e o nome da startup", async () => {
    abrir()
    expect(await screen.findByRole("heading", { level: 1, name: "Maré Clara" })).toBeInTheDocument()
    expect(screen.getByText("Texto de objetivos")).toBeInTheDocument()
  })

  it("com o documento lido e o perfil ainda a caminho, continua carregando, sem anunciar uma falha", async () => {
    const perfil = Promise.withResolvers<void>()
    const normal = pedidos.getMockImplementation()!
    pedidos.mockImplementation(async (url, init) => (url === "/api/jornada" ? perfil.promise.then(() => normal(url, init)) : normal(url, init)))
    abrir()
    await waitFor(() => expect(pedidos).toHaveBeenCalledWith("/api/documentos/requisitos", expect.anything()))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent("Carregando documento")
    perfil.resolve()
    expect(await screen.findByRole("heading", { level: 1, name: "Maré Clara" })).toBeInTheDocument()
    pedidos.mockImplementation(normal)
  })

  it("salva o que falta antes de ler", async () => {
    receberLeitura(lido() as never)
    editarTexto("requisitos", "objetivos", "Só nesta aba")
    abrir()
    expect(await screen.findByText("Só nesta aba")).toBeInTheDocument()
  })

  it("com texto que não pôde ser salvo, avisa em vez de imprimir sem ele", async () => {
    receberLeitura(lido() as never)
    editarTexto("requisitos", "objetivos", "Só nesta aba")
    gravar = () => json({ erro: "x", motivo: "secao_alterada" }, 409)
    abrir()
    expect(await screen.findByRole("heading", { name: "Falta salvar o seu texto" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Imprimir ou salvar PDF" })).not.toBeInTheDocument()
  })

  it("durante a avaliação, traz o texto enviado, mesmo com texto recusado nesta aba", async () => {
    receberLeitura(lido() as never)
    editarTexto("requisitos", "objetivos", "Não entrou")
    mudarSecao("requisitos", "objetivos", () => ({ estado: "erro", conflito: { motivo: "documento_em_avaliacao" } }))
    responderDocumento({ tipo: "requisitos", situacao: "em-avaliacao" })
    abrir()
    expect(await screen.findByText("Texto de objetivos")).toBeInTheDocument()
    expect(screen.queryByText("Não entrou")).not.toBeInTheDocument()
  })

  it("sem documento, leva ao preenchimento", async () => {
    numero = 0
    abrir()
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/documentos/requisitos"))
    expect(screen.queryByRole("button", { name: "Imprimir ou salvar PDF" })).not.toBeInTheDocument()
  })
})
