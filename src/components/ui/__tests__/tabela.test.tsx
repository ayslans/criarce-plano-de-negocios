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
})
