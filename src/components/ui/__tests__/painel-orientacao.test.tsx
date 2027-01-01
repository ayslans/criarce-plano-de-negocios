import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { PainelOrientacao } from "@/components/ui/painel-orientacao"

const orientacao = {
  finalidade: "Define quanto cobrar.",
  itens: [
    { campo: "Preço de venda", como: "Quanto o cliente paga.", exemplo: "R$ 450" },
    { campo: "Desconto", como: "Deixe em branco se não houver." },
  ],
}

const montar = (titulo = "Preço") =>
  render(
    <PainelOrientacao titulo={titulo} descricao="O valor da oferta." orientacao={orientacao} acao={<button>Sugerir com IA</button>}>
      <input aria-label="Valor" />
    </PainelOrientacao>,
  )

const botao = (nome = "Como preencher: Preço") => screen.getByRole("button", { name: nome })
const aberto = () => screen.queryByText("Define quanto cobrar.") !== null

describe("PainelOrientacao", () => {
  it("fechado, o painel sai da página e o (i) não aponta para ele", () => {
    montar()
    expect(botao()).toHaveAttribute("aria-expanded", "false")
    expect(botao()).not.toHaveAttribute("aria-controls")
    expect(aberto()).toBe(false)
    expect(screen.getByRole("region", { name: "Preço" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 2, name: "Preço" })).toBeInTheDocument()
  })

  it("aberto, o painel é uma região ligada ao (i), antes dos campos", async () => {
    montar()
    await userEvent.click(botao())
    expect(botao()).toHaveAttribute("aria-expanded", "true")
    const painel = document.getElementById(botao().getAttribute("aria-controls") ?? "")!
    expect(screen.getAllByRole("region", { name: "Preço" })).toContain(painel)
    expect(within(painel).getByRole("heading", { level: 3, name: "Preço" })).toBeInTheDocument()
    expect(within(painel).getAllByRole("term").map((dt) => dt.textContent)).toEqual(["Preço de venda", "Desconto"])
    expect(within(painel).getAllByRole("definition").map((dd) => dd.textContent)).toEqual(["Quanto o cliente paga.", "Exemplo: R$ 450", "Deixe em branco se não houver."])
    expect(painel.compareDocumentPosition(screen.getByLabelText("Valor"))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it.each(["{Enter}", " "])("a tecla %j abre sem mover o foco e fecha de novo", async (tecla) => {
    montar()
    await userEvent.tab()
    await userEvent.keyboard(tecla)
    expect(aberto()).toBe(true)
    expect(botao()).toHaveFocus()
    await userEvent.keyboard(tecla)
    expect(aberto()).toBe(false)
    expect(botao()).toHaveFocus()
  })

  it("com o painel aberto, Tab segue a ordem de leitura", async () => {
    montar()
    await userEvent.click(botao())
    for (const proximo of [
      screen.getByRole("button", { name: "Sugerir com IA" }),
      screen.getByRole("button", { name: "Fechar" }),
      screen.getByLabelText("Valor"),
    ]) {
      await userEvent.tab()
      expect(proximo).toHaveFocus()
    }
  })

  it("Esc fecha a partir do (i) e do painel, e o foco volta para o (i)", async () => {
    montar()
    await userEvent.click(botao())
    await userEvent.keyboard("{Escape}")
    expect(aberto()).toBe(false)
    await userEvent.click(botao())
    screen.getByRole("button", { name: "Fechar" }).focus()
    await userEvent.keyboard("{Escape}")
    expect(aberto()).toBe(false)
    expect(botao()).toHaveFocus()
  })

  it("Esc em um campo da seção não fecha o painel nem tira o foco de quem escreve", async () => {
    montar()
    await userEvent.click(botao())
    await userEvent.click(screen.getByLabelText("Valor"))
    await userEvent.keyboard("{Escape}")
    expect(aberto()).toBe(true)
    expect(screen.getByLabelText("Valor")).toHaveFocus()
  })

  it("Fechar fecha e devolve o foco", async () => {
    montar()
    await userEvent.click(botao())
    await userEvent.click(screen.getByRole("button", { name: "Fechar" }))
    expect(aberto()).toBe(false)
    expect(botao()).toHaveFocus()
  })

  it("passar o mouse não abre", async () => {
    montar()
    await userEvent.hover(botao())
    expect(botao()).toHaveAttribute("aria-expanded", "false")
  })

  it("mantém abertos os painéis de seções diferentes", async () => {
    montar()
    montar("Promoção")
    await userEvent.click(botao())
    await userEvent.click(botao("Como preencher: Promoção"))
    expect(screen.getAllByText("Define quanto cobrar.")).toHaveLength(2)
  })

  it("tela de leitura usa Como ler, e sem orientação não há (i)", () => {
    const { rerender } = render(<PainelOrientacao titulo="DRE" orientacao={{ ...orientacao, leitura: true }}>x</PainelOrientacao>)
    expect(botao("Como ler: DRE")).toBeInTheDocument()
    rerender(<PainelOrientacao titulo="DRE">x</PainelOrientacao>)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
