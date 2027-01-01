import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Tabela } from "@/components/ui/tabela"

const montar = (nomeVisivel?: true) =>
  render(
    <Tabela
      nome="Custos do mês"
      nomeVisivel={nomeVisivel}
      colunas={[{ titulo: "Descrição" }, { titulo: "Valor mensal", numero: true }, { titulo: "Situação" }]}
      linhas={[
        { id: "aluguel", celulas: ["Aluguel", "R$ 1.200,00", "Pago"] },
        { id: "luz", celulas: ["Luz", "R$ 350,00", "A pagar"] },
      ]}
    />,
  )

describe("Tabela", () => {
  it("tem nome e cabeçalhos de coluna e de linha", () => {
    montar()
    expect(screen.getByRole("table", { name: "Custos do mês" })).toBeInTheDocument()
    expect(screen.queryByText("Custos do mês")).not.toBeInTheDocument()
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Descrição", "Valor mensal", "Situação"])
    expect(screen.getAllByRole("rowheader").map((th) => th.textContent)).toEqual(["Aluguel", "Luz"])
  })

  it("junto de um gráfico, o nome fica à vista", () => {
    montar(true)
    expect(screen.getByText("Custos do mês").tagName).toBe("CAPTION")
    expect(screen.getByRole("table", { name: "Custos do mês" })).not.toHaveAttribute("aria-label")
  })

  it("números e o título da coluna ficam à direita, e o número não quebra", () => {
    montar()
    expect(screen.getByRole("columnheader", { name: "Valor mensal" })).toHaveClass("text-right")
    expect(screen.getByRole("cell", { name: "R$ 1.200,00" })).toHaveClass("text-right", "whitespace-nowrap")
    for (const celula of [screen.getByRole("columnheader", { name: "Situação" }), screen.getByRole("cell", { name: "Pago" }), screen.getByRole("rowheader", { name: "Luz" })])
      expect(celula).not.toHaveClass("text-right")
  })

  it("com quatro colunas ou mais, cada valor leva o nome da coluna para a leitura em blocos", () => {
    render(
      <Tabela
        nome="Cenários"
        colunas={[{ titulo: "Cenário" }, { titulo: "Receita", numero: true }, { titulo: "Custo", numero: true }, { titulo: "Resultado", numero: true }]}
        linhas={[{ id: "a", celulas: ["Descontos", "R$ 3,00", "R$ 2,00", "R$ 1,00"] }]}
      />,
    )
    const tabela = screen.getByRole("table", { name: "Cenários" })
    expect(tabela).toHaveClass("tabela-empilha")
    // O nome repetido é só visual: o leitor de tela já anuncia o cabeçalho.
    expect(screen.getByRole("cell", { name: "R$ 2,00" }).querySelector("[aria-hidden=true]")).toHaveTextContent("Custo")
  })

  it("com até três colunas, continua tabela", () => {
    montar()
    expect(screen.getByRole("table")).not.toHaveClass("tabela-empilha")
    expect(screen.getByRole("cell", { name: "Pago" }).textContent).toBe("Pago")
  })

  it("colunas com o mesmo título não deixam valor antigo na tela", () => {
    const comTitulos = (titulos: string[]) => (
      <Tabela
        nome="Realização"
        colunas={[{ titulo: "Item" }, ...titulos.map((titulo) => ({ titulo, numero: true as const }))]}
        linhas={[{ id: "receita", celulas: ["Receita", ...titulos.map((t, i) => `${t} ${i}`)] }]}
      />
    )
    const { rerender } = render(comTitulos(["50%", "50%", "100%"]))
    rerender(comTitulos(["60%", "70%", "100%"]))
    expect(screen.getAllByRole("cell").map((c) => c.lastChild?.textContent)).toEqual(["60% 0", "70% 1", "100% 2"])
  })
})
