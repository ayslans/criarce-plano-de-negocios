import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { AvisoSalvamento } from "@/components/ui/aviso-salvamento"

describe("AvisoSalvamento", () => {
  it.each([
    ["salvo", "Salvo"],
    ["salvando", "Salvando"],
    ["pendente", "Alterações pendentes"],
    ["erro", "Não salvo"],
    ["conflito", "Não salvo, escolha o texto"],
  ] as const)("na situação %s, diz %j com ícone", (situacao, texto) => {
    const { container } = render(<AvisoSalvamento situacao={situacao} />)
    expect(screen.getByRole("status")).toHaveTextContent(texto)
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
  })

  it("troca o texto na mesma região e deixa o tempo fora dela", () => {
    const { rerender } = render(<AvisoSalvamento situacao="salvo" tempo="há 2 min" />)
    const regiao = screen.getByRole("status")
    expect(regiao.textContent).toBe("Salvo")
    expect(screen.getByText("há 2 min")).toBeInTheDocument()
    rerender(<AvisoSalvamento situacao="erro" tempo="há 2 min" />)
    expect(screen.getByRole("status")).toBe(regiao)
    expect(regiao.textContent).toBe("Não salvo")
    expect(screen.queryByText("há 2 min")).not.toBeInTheDocument()
  })
})
