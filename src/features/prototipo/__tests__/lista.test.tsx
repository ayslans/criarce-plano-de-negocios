import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DocumentosLayout from "@/app/documentos/layout"
import ListaPage from "@/app/documentos/lista/page"
import MentorLayout from "@/app/mentor/layout"
import MontarListaPage, { generateStaticParams } from "@/app/mentor/[startup]/lista/page"
import StartupsPage from "@/app/mentor/startups/page"
import { ComQuery } from "@/features/__tests__/com-query"
import { listaDoPrototipo } from "@/features/prototipo/lista"
import { criarEquipe, deixarEquipe, definirMentoria, entrarComo, recomecar, usePrototipo } from "@/features/prototipo/store"
import type { StartupId } from "@/features/prototipo/tipos"

// Antes dos imports: modoDemo escolhe as telas do protótipo.
const { push, replace } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_MODO_DEMO = "1"
  return { push: vi.fn(), replace: vi.fn() }
})
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))

const pedir = vi.fn()

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal("fetch", pedir)
  recomecar()
})
afterEach(() => {
  // O protótipo não tem servidor.
  expect(pedir).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome })
const clicar = (nome: string | RegExp) => userEvent.click(botao(nome))
const painel = (numero: number) => within(screen.getByRole("region", { name: `Item ${numero}` }))

async function montar(startup: StartupId) {
  entrarComo("helena")
  const pagina = await MontarListaPage({ params: Promise.resolve({ startup }) })
  return render(
    <ComQuery>
      <MentorLayout>{pagina}</MentorLayout>
    </ComQuery>,
  )
}
const acompanharMarina = () => {
  criarEquipe("marina")
  definirMentoria("marina", true)
}

describe("Helena monta a lista", () => {
  it("em Startups, a Maré Clara já recebeu uma lista, e a Horta Viva ainda não", () => {
    acompanharMarina()
    entrarComo("helena")
    render(
      <ComQuery>
        <MentorLayout>
          <StartupsPage />
        </MentorLayout>
      </ComQuery>,
    )
    expect(screen.getByRole("link", { name: "Atualizar lista: Lista de Compras, Maré Clara" })).toHaveAttribute("href", "/mentor/caio/lista")
    expect(screen.getByRole("link", { name: "Montar lista: Lista de Compras, Horta Viva" })).toHaveAttribute("href", "/mentor/marina/lista")
  })

  it("inclui um item, pesquisa os preços de exemplo e envia; o histórico conta tudo", async () => {
    acompanharMarina()
    await montar("marina")
    await userEvent.click(await screen.findByRole("button", { name: "Adicionar item" }))
    await userEvent.type(painel(1).getByRole("textbox", { name: "Item" }), "Sensor de umidade")
    await clicar("Pesquisar preços com IA")
    expect(await painel(1).findByText("Exemplo de pesquisa de preços", undefined, { timeout: 3000 })).toBeInTheDocument()
    expect(painel(1).getAllByRole("listitem")).toHaveLength(3)
    expect(screen.queryByRole("button", { name: "Retirar autorização" })).not.toBeInTheDocument()
    await clicar("Retirar a oferta de Loja Exemplo A: Sensor de umidade")
    await waitFor(() => expect(usePrototipo.getState().listas.marina.itens[0].ofertas).toHaveLength(2))
    await clicar("Enviar lista")
    await userEvent.click(within(await screen.findByRole("dialog", { name: "Enviar a lista à Horta Viva?" })).getByRole("button", { name: "Enviar lista" }))
    await screen.findByText("Lista enviada à Horta Viva.")
    expect(usePrototipo.getState().listas.marina.envios).toMatchObject([{ autoria: "Helena Prado", itens: [{ item: "Sensor de umidade", ofertas: [{}, {}] }] }])
    await clicar("Ver histórico")
    const historico = within(await screen.findByRole("region", { name: "Histórico de alterações" }))
    await waitFor(() =>
      expect(historico.getAllByRole("listitem").map((li) => li.querySelector("strong")?.textContent)).toEqual([
        "Lista enviada à startup",
        "Oferta para Sensor de umidade, Loja Exemplo A",
        "Oferta para Sensor de umidade, Loja Exemplo A",
        "Oferta para Sensor de umidade, Loja Exemplo B",
        "Oferta para Sensor de umidade, Loja Exemplo C",
        "Item incluído: Sensor de umidade",
      ]),
    )
  })

  it("depois do envio, Marina passa a ver a lista", async () => {
    acompanharMarina()
    entrarComo("marina")
    const recebida = () =>
      render(
        <ComQuery>
          <DocumentosLayout>
            <ListaPage />
          </DocumentosLayout>
        </ComQuery>,
      )
    const antes = recebida()
    expect(replace).toHaveBeenCalledWith("/planos")
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
    antes.unmount()
    const servico = listaDoPrototipo("marina")
    await servico.gravar({ versao: null, itens: [{ id: "a".repeat(32), item: "Placa", quantidade: 2, especificacoes: "", referencia: "" }], chave: "x" }, false)
    await servico.enviar(1, "y")
    recebida()
    expect(screen.getByRole("heading", { level: 2, name: "Placa" })).toBeInTheDocument()
    expect(screen.getByText(/^Enviada por Helena Prado, mentoria, em/)).toBeInTheDocument()
    expect(screen.getByText("Sem preços pesquisados.")).toBeInTheDocument()
  })

  it("enviar de novo sem mudança é recusado, como no servidor", async () => {
    await montar("caio")
    await userEvent.click(await screen.findByRole("button", { name: "Enviar lista" }))
    const dialogo = within(await screen.findByRole("dialog"))
    await userEvent.click(dialogo.getByRole("button", { name: "Enviar lista" }))
    expect(await dialogo.findByRole("alert")).toHaveTextContent("Esta lista já foi enviada.")
  })

  it("sem o vínculo, não mostra a lista", async () => {
    await montar("marina")
    expect(screen.getByRole("alert")).toHaveTextContent("Sua conta não tem acesso a esta startup.")
  })

  it("a lista fica com a equipe: quem a deixa recomeça sem itens", async () => {
    act(() => deixarEquipe("caio"))
    expect(usePrototipo.getState().listas.caio).toEqual({ versao: 0, itens: [], envios: [], alteracoes: [] })
  })

  it("a exportação estática gera a tela das duas startups", () => {
    expect(generateStaticParams()).toEqual([{ startup: "marina" }, { startup: "caio" }])
  })
})
