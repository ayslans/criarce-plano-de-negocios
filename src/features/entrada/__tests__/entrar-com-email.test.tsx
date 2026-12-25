import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, responderConta, responderToken } from "@/lib/__tests__/com-token"
import { usePlanStore } from "@/stores/usePlanStore"

const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

const assign = vi.fn()
const buscar = vi.fn()
const ok = () => new Response(null, { status: 204 })
const recusa = (erro: string) => Response.json({ erro }, { status: 400 })
const corpos = () => buscar.mock.calls.map(([url, { body }]) => [url, JSON.parse(body)])

beforeEach(() => {
  vi.stubGlobal("fetch", comToken(buscar.mockReset().mockImplementation(async () => ok())))
  responderToken(200)
  responderConta(200)
  // URL completa: o next/image também lê window.location.
  vi.stubGlobal("location", Object.assign(new URL("http://localhost:3000/entrar"), { assign }))
  assign.mockReset()
  push.mockReset()
  usePlanStore.setState(usePlanStore.getInitialState())
})
afterEach(() => vi.unstubAllGlobals())

const clicar = (nome: string) => userEvent.click(screen.getByRole("button", { name: nome }))

async function chegarAoCodigo(atalho = "Entrar com código") {
  render(<TelaEntrada comEmail />)
  // O e-mail já digitado acompanha a troca de tela.
  await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.com")
  await clicar(atalho)
  expect(screen.getByLabelText("E-mail")).toHaveFocus()
  await clicar("Receber código")
  return screen.findByLabelText("Código de 6 números")
}

describe("EntrarComEmail", () => {
  it("pede o código, confirma e abre a jornada", async () => {
    const campo = await chegarAoCodigo()
    expect(screen.getByRole("link", { name: "Entrar com Google" })).toBeInTheDocument()
    expect(campo).toHaveFocus()
    expect(campo).toHaveValue("")
    expect(screen.getByRole("status")).toHaveTextContent("ana@exemplo.com")
    await userEvent.type(campo, "012345{Enter}")
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/jornada"))
    expect(corpos()).toEqual([
      ["/auth/email", { email: "ana@exemplo.com" }],
      ["/auth/email/verificar", { email: "ana@exemplo.com", codigo: "012345" }],
    ])
  })

  it("entra com e-mail e senha", async () => {
    render(<TelaEntrada comEmail />)
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.com")
    await userEvent.type(screen.getByLabelText("Senha"), " minha senha{Enter}")
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/jornada"))
    expect(corpos()).toEqual([["/auth/senha", { email: "ana@exemplo.com", senha: " minha senha" }]])
  })

  it.each([
    ["mentor", "startup", "/jornada"],
    ["mentor", "mentor", "/mentor"],
    ["startup", "mentor", "/mentor"],
    ["startup", "criarce", "/administracao"],
  ] as const)("pela entrada de %s, a conta %s vai a %s", async (perfil, tipo, destino) => {
    responderConta(200, { tipo })
    render(<TelaEntrada comEmail perfil={perfil} />)
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.com")
    await userEvent.type(screen.getByLabelText("Senha"), "senha-ficticia{Enter}")
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith(destino))
    // Até a página sair, outro clique repetiria a entrada.
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.getByRole("button", { name: "Entrar" })).toBeDisabled()
  })

  it("com a senha errada avisa e mantém o que foi digitado", async () => {
    buscar.mockResolvedValueOnce(recusa("E-mail ou senha incorretos."))
    render(<TelaEntrada comEmail />)
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@exemplo.com")
    await userEvent.type(screen.getByLabelText("Senha"), "errada{Enter}")
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.")
    expect(screen.getByLabelText("Senha")).toHaveValue("errada")
    expect(assign).not.toHaveBeenCalled()
  })

  it("mostra e esconde a senha", async () => {
    render(<TelaEntrada comEmail />)
    const senha = screen.getByLabelText("Senha")
    expect(senha).toHaveAttribute("type", "password")
    await clicar("Mostrar senha")
    expect(senha).toHaveAttribute("type", "text")
    expect(screen.getByRole("button", { name: "Mostrar senha" })).toHaveAttribute("aria-pressed", "true")
    expect(buscar).not.toHaveBeenCalled()
  })

  it("cria a senha com o código recebido", async () => {
    const campo = await chegarAoCodigo("Criar ou trocar senha")
    await userEvent.type(campo, "012345")
    await userEvent.type(screen.getByLabelText(/^Nova senha/), "senha-nova-1")
    await clicar("Salvar e entrar")
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/jornada"))
    expect(corpos()[1]).toEqual(["/auth/email/verificar", { email: "ana@exemplo.com", codigo: "012345", senha: "senha-nova-1" }])
  })

  it("mostra o erro do servidor e continua na mesma etapa", async () => {
    const campo = await chegarAoCodigo()
    buscar.mockResolvedValueOnce(recusa("Código incorreto."))
    await userEvent.type(campo, "000000{Enter}")
    expect(await screen.findByRole("alert")).toHaveTextContent("Código incorreto.")
    expect(campo).toHaveAttribute("aria-invalid", "true")
    expect(assign).not.toHaveBeenCalled()
  })

  it("sem rede avisa e não avança", async () => {
    buscar.mockRejectedValueOnce(new TypeError("fetch failed"))
    render(<TelaEntrada comEmail />)
    await clicar("Entrar com código")
    await clicar("Receber código")
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível falar com o servidor.")
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument()
  })

  it("permite pedir outro código e trocar o e-mail", async () => {
    await chegarAoCodigo()
    await clicar("Enviar outro código")
    await waitFor(() => expect(buscar).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByRole("button", { name: "Usar outro e-mail" })).toBeEnabled())
    await clicar("Usar outro e-mail")
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@exemplo.com")
  })

  it("com alterações não salvas volta ao plano sem recarregar a página", async () => {
    const campo = await chegarAoCodigo()
    const plano = { ...planoPadrao("Teste"), id: "p1" }
    usePlanStore.getState().hidratar(plano)
    usePlanStore.getState().atualizarSecao("capa", { ...plano.capa, empresa: "Pendente" })
    // Outro plano aberto, sem pendências: o texto por salvar está no que ficou para trás.
    usePlanStore.getState().hidratar({ ...planoPadrao("Outro"), id: "p2" })
    await userEvent.type(campo, "012345{Enter}")
    await waitFor(() => expect(push).toHaveBeenCalledWith("/planos/p1/capa"))
    expect(assign).not.toHaveBeenCalled()
  })
})
