import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, renderHook, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { ComQuery } from "@/features/__tests__/com-query"
import { AvaliacaoConsultor } from "@/components/shared/AvaliacaoConsultor"
import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"
import { FormularioSumario } from "@/features/estrategico/components/FormularioSumario"
import { FormularioMercado } from "@/features/mercado/components/FormularioMercado"
import { useAutosave } from "@/features/plano/hooks"
import { planoPadrao } from "@/features/plano/schema"
import { comToken } from "@/lib/__tests__/com-token"
import { usePlanStore } from "@/stores/usePlanStore"

const caminho = vi.hoisted(() => ({ atual: "/planos/p1/fofa" }))
const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({
  usePathname: () => caminho.atual,
  useRouter: () => ({ push }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const emTela = (tela: ReactNode, rota: string) => {
  caminho.atual = rota
  return render(<DashboardLayout>{tela}</DashboardLayout>, { wrapper: ComQuery })
}

beforeEach(() => {
  push.mockReset()
  usePlanStore.setState(usePlanStore.getInitialState())
  usePlanStore.getState().hidratar({ ...planoPadrao("Teste"), id: "p1" })
})
afterEach(() => vi.restoreAllMocks())

const espiarAtualizacao = () => {
  const original = usePlanStore.getState().atualizarSecao
  const espia = vi.fn(original)
  usePlanStore.setState({ atualizarSecao: espia })
  return espia
}

describe("FOFA", () => {
  it("mostra os quatro cards", () => {
    emTela(<FormularioFofa />, "/planos/p1/fofa")
    for (const titulo of ["Forças", "Fraquezas", "Oportunidades", "Ameaças"]) {
      expect(screen.getByRole("heading", { name: titulo })).toBeInTheDocument()
    }
  })

  it("adicionar item em Forças e sair do campo grava na store", async () => {
    const espia = espiarAtualizacao()
    const user = userEvent.setup()
    emTela(<FormularioFofa />, "/planos/p1/fofa")

    await user.click(screen.getByRole("button", { name: "Adicionar item em Forças" }))
    await user.type(screen.getByRole("textbox", { name: "Forças, item 1" }), "Equipe experiente")
    await user.tab()

    expect(espia).toHaveBeenCalledWith("fofa", expect.objectContaining({ forcas: ["Equipe experiente"] }))
    expect(usePlanStore.getState().plano?.fofa.forcas).toEqual(["Equipe experiente"])
  })
})

describe("Mercado", () => {
  it("adicionar dois concorrentes e remover o primeiro deixa só o segundo", async () => {
    const user = userEvent.setup()
    emTela(<FormularioMercado />, "/planos/p1/mercado")
    const adicionar = screen.getByRole("button", { name: "Adicionar concorrente" })

    await user.click(adicionar)
    await user.type(screen.getByRole("textbox", { name: "Nome do concorrente 1" }), "Alfa")
    await user.click(adicionar)
    await user.type(screen.getByRole("textbox", { name: "Nome do concorrente 2" }), "Beta")
    await user.click(screen.getByRole("button", { name: "Remover concorrente 1" }))

    const nomes = screen.getAllByRole("textbox", { name: /Nome do concorrente/ })
    expect(nomes).toHaveLength(1)
    expect(nomes[0]).toHaveValue("Beta")
    expect(usePlanStore.getState().plano?.mercado.concorrentes.map((c) => c.nome)).toEqual(["Beta"])
  })
})

describe("Sumário", () => {
  it("campo obrigatório vazio mostra o erro em português e não navega", async () => {
    const user = userEvent.setup()
    emTela(<FormularioSumario />, "/planos/p1/sumario")

    await user.click(screen.getByRole("button", { name: "Salvar e continuar" }))

    const campo = screen.getByRole("textbox", { name: /Resumo do negócio/ })
    expect(campo).toHaveAttribute("aria-invalid", "true")
    expect(await screen.findByText("Descreva o seu negócio em poucas linhas.")).toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
  })

  it("com o campo preenchido grava a seção e navega para a próxima tela", async () => {
    const user = userEvent.setup()
    emTela(<FormularioSumario />, "/planos/p1/sumario")

    await user.type(screen.getByRole("textbox", { name: /Resumo do negócio/ }), "Padaria artesanal em Fortaleza")
    await user.click(screen.getByRole("button", { name: "Salvar e continuar" }))

    expect(usePlanStore.getState().plano?.sumario.resumoNegocio).toBe("Padaria artesanal em Fortaleza")
    expect(push).toHaveBeenCalledWith("/planos/p1/mercado")
  })
})

describe("AvaliacaoConsultor", () => {
  it("grava a avaliação Bom do bloco", async () => {
    const user = userEvent.setup()
    render(<AvaliacaoConsultor blocoId="fofa" />)

    await user.click(screen.getByRole("radio", { name: /Bom/ }))

    expect(usePlanStore.getState().plano?.avaliacoes["fofa"]).toBe("Bom")
    expect(screen.getByRole("radio", { name: /Bom/ })).toBeChecked()
    expect(screen.getByText(/Informação completa e consistente/)).toBeInTheDocument()
  })

  it("alterar a avaliação dispara PATCH para sections/avaliacoes", async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })
    vi.stubGlobal("fetch", comToken(fetchMock))
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    renderHook(() => useAutosave("p1"), { wrapper })

    act(() => {
      const { plano, atualizarSecao } = usePlanStore.getState()
      atualizarSecao("avaliacoes", { ...plano!.avaliacoes, fofa: "Ótimo" })
    })
    await act(() => vi.advanceTimersByTimeAsync(900))

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/plans/p1/sections/avaliacoes")
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body)).toEqual({ fofa: "Ótimo" })
    expect(usePlanStore.getState().dirty.size).toBe(0)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
})

describe("ListaDinamica acessível", () => {
  it("cada card de FOFA é uma região nomeada", () => {
    emTela(<FormularioFofa />, "/planos/p1/fofa")
    expect(within(screen.getByRole("region", { name: "Forças" })).getByRole("button", { name: "Adicionar item em Forças" })).toBeInTheDocument()
  })
})
