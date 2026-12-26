import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import Page, { metadata } from "@/app/design-system/page"

afterEach(() => vi.unstubAllGlobals())

describe("página do design system", () => {
  it("fica fora dos buscadores", () => {
    expect(metadata.robots).toEqual({ index: false })
  })

  it("mostra os componentes e os campos sem pedidos de rede", () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    const { container } = render(<Page />)

    expect(screen.getAllByRole("main")).toHaveLength(1)
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    // Personagem nas cinco poses
    const poses = [...container.querySelectorAll("img")].map((img) => decodeURIComponent(img.getAttribute("src") ?? "").match(/ivo-(\w+)\.webp/)?.[1])
    expect(poses).toEqual(["acenando", "frente", "apontando", "pensando", "aprovando"])
    // CartaoEscolha, Passos, Etiqueta e CartaoFase
    expect(screen.getByText("Trilha atual")).toBeInTheDocument()
    expect(screen.getByText("Passo 1 de 2")).toBeInTheDocument()
    for (const tom of ["Neutro", "Info", "Marca", "Alerta", "Aceito"]) expect(screen.getByText(tom)).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Prova de Conceito" })).toBeInTheDocument()
    // Fase concluída, próximo passo e selo
    expect(screen.getByText("Concluída")).toBeInTheDocument()
    expect(screen.getByText("Próximo passo")).toBeInTheDocument()
    expect(screen.getByText("Conheceu o caminho da concepção à fabricação.")).toBeInTheDocument()

    expect(screen.getByLabelText("Telefone")).toHaveAttribute("type", "tel")
    expect(screen.getByRole("checkbox", { name: "Tenho 18 anos ou mais" })).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })
})
