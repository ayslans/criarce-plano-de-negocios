import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { AcoesEtapa } from "@/components/ui/acoes-etapa"

describe("AcoesEtapa", () => {
  it("Voltar é um link, e a ação principal avisa quem usa, por clique e teclado", async () => {
    const aoContinuar = vi.fn()
    render(<AcoesEtapa hrefVoltar="#mercado" rotulo="Salvar e continuar" aoContinuar={aoContinuar} />)
    expect(screen.getByRole("link", { name: "Voltar" })).toHaveAttribute("href", "#mercado")
    const acao = screen.getByRole("button", { name: "Salvar e continuar" })
    expect(acao.querySelector("svg")).toBeInTheDocument()
    await userEvent.click(acao)
    await userEvent.keyboard("{Enter}")
    expect(aoContinuar).toHaveBeenCalledTimes(2)
  })

  it("na primeira tela não há Voltar", () => {
    render(<AcoesEtapa rotulo="Salvar e continuar" aoContinuar={() => {}} />)
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("na última tela a ação não traz a seta", () => {
    render(<AcoesEtapa hrefVoltar="#dre" rotulo="Salvar" ultima aoContinuar={() => {}} />)
    expect(screen.getByRole("button", { name: "Salvar" }).querySelector("svg")).not.toBeInTheDocument()
  })
})
