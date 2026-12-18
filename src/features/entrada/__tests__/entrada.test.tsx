import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { validarEntrada } from "@/features/entrada/components/FormularioEntrada"
import { STARTUPS_PORTFOLIO } from "@/features/entrada/startups-portfolio"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

describe("validarEntrada", () => {
  it("aceita e-mail e senha preenchidos", () => {
    expect(validarEntrada("ana@startup.com.br", "segredo")).toEqual({})
  })

  it("rejeita e-mail inválido e senha vazia", () => {
    expect(validarEntrada("ana", "")).toEqual({ email: "Informe um e-mail válido.", senha: "Informe a senha." })
  })
})

describe("TelaEntrada", () => {
  beforeEach(() => push.mockClear())

  it("mostra marca, lema e assinatura institucional", () => {
    render(<TelaEntrada />)
    expect(screen.getByRole("heading", { level: 1, name: /seu plano que impulsiona o ceará/i })).toBeInTheDocument()
    expect(screen.getByAltText("CriarCE")).toBeInTheDocument()
    expect(screen.getByText("Ceará")).toHaveClass("text-verde-ceara")
    expect(screen.getByAltText(/governo do estado do ceará/i)).toBeInTheDocument()
  })

  it("lista cada startup real uma vez para leitores de tela, com foto", () => {
    render(<TelaEntrada />)
    const carrossel = screen.getByRole("region", { name: /startups do portfólio/i })
    expect(within(carrossel).getAllByRole("listitem")).toHaveLength(STARTUPS_PORTFOLIO.length)
    expect(within(carrossel).getAllByRole("img", { name: "Foto da Safenest" })).toHaveLength(1)
  })

  it("não avança com campos inválidos e anuncia os erros", async () => {
    render(<TelaEntrada />)
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }))
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getAllByRole("alert")).toHaveLength(2)
    expect(push).not.toHaveBeenCalled()
  })

  it("segue para os planos com dados válidos", async () => {
    render(<TelaEntrada />)
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@startup.com.br")
    await userEvent.type(screen.getByLabelText("Senha"), "segredo")
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }))
    expect(push).toHaveBeenCalledWith("/planos")
  })
})
