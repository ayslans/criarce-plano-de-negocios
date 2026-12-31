import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { CabecalhoTela } from "@/components/ui/cabecalho-tela"
import { Etiqueta } from "@/components/ui/etiqueta"

describe("CabecalhoTela", () => {
  it("mostra documento, situação, título, introdução e dica", () => {
    render(<CabecalhoTela documento="Plano de Negócios" situacao={<Etiqueta tom="info">Em preenchimento</Etiqueta>} titulo="Mercado" introducao="Quem compra." dica="Toque nos ícones (i)." />)
    expect(screen.getByRole("heading", { level: 1, name: "Mercado" })).toBeInTheDocument()
    for (const texto of ["Plano de Negócios", "Em preenchimento", "Quem compra.", "Toque nos ícones (i)."]) expect(screen.getByText(texto)).toBeInTheDocument()
  })

  it("aceita outro nível de título", () => {
    render(<CabecalhoTela documento="Plano de Negócios" titulo="Mercado" introducao="Quem compra." nivel="h2" />)
    expect(screen.getByRole("heading", { level: 2, name: "Mercado" })).toBeInTheDocument()
  })
})
