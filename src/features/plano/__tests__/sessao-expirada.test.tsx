import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PlanoCarregado } from "@/features/plano/components/PlanoCarregado"
import { ListaPlanos } from "@/features/plano/ListaPlanos"
import { usePlanStore } from "@/stores/usePlanStore"

const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "p1" }), useRouter: () => ({ push }) }))

const assign = vi.fn()
const fetchMock = vi.fn()
const resposta = (status: number, corpo: unknown = {}) => ({ ok: status < 400, status, json: async () => corpo })

// Sem retry: false aqui, de propósito: a tela não pode insistir numa sessão expirada.
const renderizar = (tela: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{tela}</QueryClientProvider>)

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("location", { assign })
  fetchMock.mockReset()
  assign.mockReset()
  usePlanStore.setState(usePlanStore.getInitialState())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe("sessão expirada", () => {
  it("na lista de planos, 401 leva a /entrar sem repetir a consulta", async () => {
    fetchMock.mockResolvedValue(resposta(401))
    renderizar(<ListaPlanos />)
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("ao abrir um plano, 401 leva a /entrar", async () => {
    fetchMock.mockResolvedValue(resposta(401))
    renderizar(<PlanoCarregado>conteudo</PlanoCarregado>)
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"))
  })

  it("ao criar um plano, 401 leva a /entrar", async () => {
    fetchMock.mockResolvedValueOnce(resposta(200, [])).mockResolvedValue(resposta(401))
    renderizar(<ListaPlanos />)
    await screen.findByText(/Nenhum plano ainda/)
    await userEvent.click(screen.getByRole("button", { name: "Novo plano" }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"))
    expect(push).not.toHaveBeenCalled()
  })
})
