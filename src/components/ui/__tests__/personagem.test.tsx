import { existsSync } from "node:fs"
import { join } from "node:path"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Personagem } from "@/components/ui/personagem"

describe("Personagem", () => {
  it("mostra o nome e anuncia a troca de fala", () => {
    const { rerender } = render(<Personagem pose="acenando">Boas-vindas!</Personagem>)
    expect(screen.getByText("Ivo Criativo")).toBeInTheDocument()
    expect(screen.getByText("Boas-vindas!")).toHaveAttribute("aria-live", "polite")
    rerender(<Personagem pose="frente">Prazer, Marina!</Personagem>)
    expect(screen.getByText("Prazer, Marina!")).toHaveAttribute("aria-live", "polite")
  })

  it.each(["acenando", "frente", "apontando", "pensando", "aprovando"] as const)("mostra o Ivo na pose %s, como imagem decorativa", (pose) => {
    const { container } = render(<Personagem pose={pose}>Olá!</Personagem>)
    const imagem = container.querySelector("img")
    expect(decodeURIComponent(imagem?.getAttribute("src") ?? "")).toContain(`/personagem/ivo-${pose}.webp`)
    expect(imagem).toHaveAttribute("alt", "")
    expect(existsSync(join(process.cwd(), "public/personagem", `ivo-${pose}.webp`))).toBe(true)
  })
})
