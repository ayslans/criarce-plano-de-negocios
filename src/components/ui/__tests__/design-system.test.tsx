import { render, screen, within } from "@testing-library/react"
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
    // Personagem nas cinco poses, e o mini no painel de orientação
    const poses = [...container.querySelectorAll("img")].map((img) => decodeURIComponent(img.getAttribute("src") ?? "").match(/ivo-(\w+)\.webp/)?.[1])
    expect(poses).toEqual(["acenando", "frente", "apontando", "pensando", "aprovando", "pensando"])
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

    // Base comum das telas do plano
    expect(screen.getByRole("heading", { name: "Plano de marketing" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Como preencher: Promoção" })).toBeInTheDocument()
    expect(screen.getByRole("navigation", { name: "Etapas do plano" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Abrir menu" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Concluir leitura" })).toBeInTheDocument()
    expect(screen.getByRole("table", { name: "Composição dos custos mensais" })).toBeInTheDocument()
    const grafico = within(screen.getByRole("region", { name: "Receita e lucro nos 5 anos" }))
    expect(grafico.getByRole("button", { name: "Como ler: Receita e lucro nos 5 anos" })).toBeInTheDocument()
    expect(grafico.getByRole("table", { name: "Receita e lucro líquido por ano" })).toBeInTheDocument()
    expect(screen.getAllByRole("status").map((aviso) => aviso.textContent)).toEqual(["Salvo", "Salvando", "Alterações pendentes", "Não salvo", "Não salvo, escolha o texto"])
    expect(fetch).not.toHaveBeenCalled()
  })
})
