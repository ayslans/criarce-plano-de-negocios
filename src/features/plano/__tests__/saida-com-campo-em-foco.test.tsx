import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import { ComQuery } from "@/features/__tests__/com-query"
import { POSICOES_CONCORRENCIA } from "@/features/estrategico/campos-marketing"
import { FormularioCapa } from "@/features/estrategico/components/FormularioCapa"
import { FormularioMarketing } from "@/features/estrategico/components/FormularioMarketing"
import { FormularioInvestimentos } from "@/features/financeiro/components/FormularioInvestimentos"
import { useAutosave } from "@/features/plano/hooks"
import { planoPadrao } from "@/features/plano/schema"
import { comToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

vi.mock("next/navigation", () => ({ usePathname: () => "/planos/p1/capa", useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const fetchMock = vi.fn()
const estado = () => usePlanStore.getState()
// Só as gravações: a tela também consulta o assistente de IA.
const enviados = () => fetchMock.mock.calls.filter(([, init]) => init?.body).map(([url, init]) => ({ url, keepalive: init.keepalive, dados: JSON.parse(init.body) }))

function Plano({ children }: { children: ReactNode }) {
  useAutosave("p1")
  return children
}
const abrir = (tela: ReactNode) => render(<DashboardLayout><Plano>{tela}</Plano></DashboardLayout>, { wrapper: ComQuery })

const recarregar = () => {
  const evento = new Event("beforeunload", { cancelable: true })
  act(() => void window.dispatchEvent(evento))
  return evento
}
const ocultar = () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
  act(() => void document.dispatchEvent(new Event("visibilitychange")))
}
const nomeDaEmpresa = () => screen.getByRole("textbox", { name: /Nome da empresa/ })

beforeEach(async () => {
  // Sem resposta: o envio de saída é conferido antes de qualquer confirmação do servidor.
  fetchMock.mockReset().mockReturnValue(new Promise(() => {}))
  vi.stubGlobal("fetch", comToken(fetchMock))
  await renovarToken()
  usePlanStore.setState(usePlanStore.getInitialState())
  estado().hidratar({ ...planoPadrao("Teste"), id: "p1" })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("saída com o cursor ainda no campo", () => {
  it.each([
    ["recarregar ou fechar", recarregar],
    ["ocultar a aba", ocultar],
  ])("%s envia o texto digitado e mantém o foco", async (_, sair) => {
    const user = userEvent.setup()
    abrir(<FormularioCapa />)
    await user.clear(nomeDaEmpresa())
    await user.type(nomeDaEmpresa(), "Padaria Sol")
    expect(fetchMock).not.toHaveBeenCalled()

    sair()

    expect(enviados()).toEqual([
      { url: "/api/plans/p1/sections/capa", keepalive: true, dados: expect.objectContaining({ empresa: "Padaria Sol" }) },
    ])
    expect(nomeDaEmpresa()).toHaveFocus()
  })

  it("campo numérico, que só converte o texto ao perder o foco, também é gravado", async () => {
    const user = userEvent.setup()
    abrir(<FormularioInvestimentos />)
    const campo = screen.getByRole("textbox", { name: "Vendas a prazo (% das vendas)" })
    await user.clear(campo)
    await user.type(campo, "40")

    recarregar()

    expect(enviados()).toHaveLength(1)
    expect(enviados()[0].dados.prazosEstoques.percentualPrazoVenda).toBe(40)
  })

  it("opção escolhida em uma lista ainda em foco também é gravada", async () => {
    const user = userEvent.setup()
    abrir(<FormularioMarketing />)
    const [lista] = screen.getAllByRole("combobox", { name: /posição frente à concorrência/ })
    const { valor } = POSICOES_CONCORRENCIA[0]
    await user.click(lista)
    await user.selectOptions(lista, valor)
    expect(lista).toHaveFocus()

    recarregar()

    expect(enviados()).toHaveLength(1)
    expect(JSON.stringify(enviados()[0].dados.produto)).toContain(`"posicao":"${valor}"`)
  })

  it("rascunho inválido não é gravado, mostra Não salvo e pede confirmação", async () => {
    const user = userEvent.setup()
    abrir(<FormularioInvestimentos />)
    const campo = screen.getByRole("textbox", { name: "Vendas a prazo (% das vendas)" })
    const antes = estado().plano
    await user.clear(campo)
    await user.type(campo, "400")

    const evento = recarregar()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(estado().plano).toBe(antes)
    expect(screen.getAllByText("Não salvo").length).toBeGreaterThan(0)
    expect(evento.defaultPrevented).toBe(true)
  })

  it("campo em foco sem alteração não envia nada nem pede confirmação", async () => {
    const user = userEvent.setup()
    abrir(<FormularioCapa />)
    await user.click(nomeDaEmpresa())

    const evento = recarregar()
    ocultar()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(evento.defaultPrevented).toBe(false)
  })

  it("se o envio ao ocultar falhar, o autosave tenta de novo", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    const user = userEvent.setup()
    abrir(<FormularioCapa />)
    await user.type(nomeDaEmpresa(), "X")

    ocultar()

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), { timeout: 2000 })
    expect(enviados()[1].dados).toEqual(enviados()[0].dados)
  })
})
