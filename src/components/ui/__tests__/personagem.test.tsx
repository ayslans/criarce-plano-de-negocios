import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Personagem } from "@/components/ui/personagem"

describe("Personagem", () => {
  it("mostra o nome e anuncia a fala, sem imagem enquanto o uso não for confirmado", () => {
    const { container, rerender } = render(<Personagem pose="acenando">Boas-vindas!</Personagem>)
    expect(screen.getByText("Ivo Criativo")).toBeInTheDocument()
    expect(screen.getByText("Boas-vindas!")).toHaveAttribute("aria-live", "polite")
    expect(container.querySelector("img")).toBeNull()
    rerender(<Personagem pose="frente">Prazer, Marina!</Personagem>)
    expect(screen.getByText("Prazer, Marina!")).toHaveAttribute("aria-live", "polite")
  })
})
