import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { CartaoSecao } from "../CartaoSecao"

const orientacao = { finalidade: "Define quanto cobrar.", itens: [{ campo: "Preço de venda", como: "Quanto o cliente paga.", exemplo: "R$ 450" }] }
const abrir = () => screen.getByRole("button", { name: "Como preencher: Preço" })

describe("orientação da seção", () => {
  it("abre com finalidade, campo, resposta e exemplo", async () => {
    render(<CartaoSecao titulo="Preço" orientacao={orientacao}>x</CartaoSecao>)
    expect(screen.queryByText("Define quanto cobrar.")).not.toBeInTheDocument()
    await userEvent.click(abrir())
    const painel = await screen.findByRole("dialog", { name: "Preço" })
    for (const texto of ["Define quanto cobrar.", "Preço de venda", "Quanto o cliente paga.", "Exemplo: R$ 450"])
      expect(within(painel).getByText(texto)).toBeInTheDocument()
  })

  it.each(["{Enter}", " "])("abre com a tecla %j, fecha com Esc e devolve o foco", async (tecla) => {
    render(<CartaoSecao titulo="Preço" orientacao={orientacao}>x</CartaoSecao>)
    await userEvent.tab()
    expect(abrir()).toHaveFocus()
    await userEvent.keyboard(tecla)
    await screen.findByRole("dialog")
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(abrir()).toHaveFocus()
  })

  it("abre ao passar o mouse sobre o (i)", async () => {
    render(<CartaoSecao titulo="Preço" orientacao={orientacao}>x</CartaoSecao>)
    await userEvent.hover(abrir())
    expect(await screen.findByRole("dialog", { name: "Preço" })).toBeInTheDocument()
  })

  it("fecha pelo botão Fechar", async () => {
    render(<CartaoSecao titulo="Preço" orientacao={orientacao}>x</CartaoSecao>)
    await userEvent.click(abrir())
    await userEvent.click(await screen.findByRole("button", { name: "Fechar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("seção de resultado usa Como ler e não muda o nome do título", () => {
    render(<CartaoSecao titulo="Preço" orientacao={{ ...orientacao, leitura: true }}>x</CartaoSecao>)
    expect(screen.getByRole("button", { name: "Como ler: Preço" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Preço" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Preço" })).toBeInTheDocument()
  })

  it("sem orientação não há botão", () => {
    render(<CartaoSecao titulo="Preço">x</CartaoSecao>)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
