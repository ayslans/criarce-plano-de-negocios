import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DocumentosPage from "@/app/documentos/lista/page"
import { resposta } from "@/features/jornada/__tests__/api-falsa"
import { item, oferta, PLACA, SENSOR } from "@/features/lista/__tests__/servidor-da-lista"
import type { Envio } from "@/features/lista/tipos"
import { comToken, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const FALHA = "Não foi possível carregar a sua lista."
const pedidos = vi.fn<(url: string) => Promise<ReturnType<typeof resposta>>>()
const responder = (...envios: Envio[]) => pedidos.mockImplementation(async () => resposta(200, { envios }))

const NOVA: Envio = {
  enviadaEm: "2027-01-05T15:00:00.000Z",
  autoria: "Helena Prado",
  itens: [
    { ...SENSOR, especificacoes: "Saída analógica", referencia: "v1.2", ofertas: [oferta("Alfa", 1890), oferta("Google", 2450, "https://www.google.com/search?q=1")] },
    { ...PLACA, referencia: "https://fabricante.example/placa" },
  ],
}
const ANTIGA: Envio = { enviadaEm: "2026-12-28T15:00:00.000Z", autoria: "Rui Melo", itens: [item("c".repeat(32), "Caixa")] }

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(pedidos))
  vi.stubGlobal("scrollTo", vi.fn())
  responderToken(200)
  await renovarToken()
  replace.mockReset()
  pedidos.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <DocumentosPage />
    </QueryClientProvider>,
  )
const cartao = async (nome: string) => within((await screen.findByRole("heading", { level: 2, name: nome })).closest("li")!)

describe("lista recebida", () => {
  it("traz a autoria, a data, os itens e as ofertas com o endereço e a data da pesquisa", async () => {
    responder(NOVA)
    abrir()
    expect(await screen.findByRole("heading", { level: 1, name: "Lista de Compras" })).toBeInTheDocument()
    expect(screen.getByText("Recebida")).toBeInTheDocument()
    expect(screen.getByText("Enviada por Helena Prado, mentoria, em 5 de janeiro de 2027.")).toBeInTheDocument()
    const sensor = await cartao("Sensor")
    for (const texto of ["Quantidade: 4", "Saída analógica", "Modelo: v1.2"]) expect(sensor.getByText(texto)).toBeInTheDocument()
    expect(sensor.getByRole("link", { name: "Ver em alfa.example, abre em outra aba" })).toHaveAttribute("rel", "noopener noreferrer")
    expect(sensor.getByRole("link", { name: "Ver em google.com, abre em outra aba" })).toBeInTheDocument()
    expect(sensor.getByText(/^Preços pesquisados em 5 de janeiro de 2027, no Google, .* sem o frete\. Confira no site antes de comprar\.$/)).toBeInTheDocument()
    const placa = await cartao("Placa")
    expect(placa.getByText("Sem preços pesquisados.")).toBeInTheDocument()
    expect(placa.getByRole("link", { name: "https://fabricante.example/placa, abre em outra aba" })).toHaveAttribute("href", "https://fabricante.example/placa")
  })

  it("é só para leitura, e com um só envio não há listas anteriores", async () => {
    responder(NOVA)
    abrir()
    await cartao("Sensor")
    const tela = within(screen.getByRole("main"))
    expect(tela.queryByRole("button")).not.toBeInTheDocument()
    expect(tela.queryByRole("textbox")).not.toBeInTheDocument()
    expect(screen.queryByText("Listas anteriores")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Voltar aos documentos" })).toHaveAttribute("href", "/planos")
  })

  it("as anteriores trazem a data, a autoria e o total, e abrem e voltam", async () => {
    responder(NOVA, ANTIGA)
    abrir()
    const anteriores = within(await screen.findByRole("region", { name: "Listas anteriores" }))
    expect(anteriores.getByText("28 de dezembro de 2026")).toBeInTheDocument()
    expect(anteriores.getByText("1 item, por Rui Melo")).toBeInTheDocument()
    await userEvent.click(anteriores.getByRole("button", { name: "Ver a lista de 28 de dezembro de 2026" }))
    await cartao("Caixa")
    expect(screen.getByText("Enviada por Rui Melo, mentoria, em 28 de dezembro de 2026.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    expect(screen.queryByRole("heading", { name: "Sensor" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Ver a lista mais recente" }))
    await cartao("Sensor")
  })

  it("antes do primeiro envio, leva a Meus documentos", async () => {
    responder()
    abrir()
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/planos"))
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
  })

  it("a falha não aparece como lista ausente, e Tentar novamente recupera", async () => {
    pedidos.mockRejectedValue(new TypeError("Failed to fetch"))
    abrir()
    expect(await screen.findByRole("alert")).toHaveTextContent(FALHA)
    expect(replace).not.toHaveBeenCalled()
    responder(NOVA)
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    await cartao("Sensor")
  })
})
