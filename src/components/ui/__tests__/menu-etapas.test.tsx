import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { GavetaEtapas } from "@/components/ui/gaveta-etapas"
import { MenuEtapas } from "@/components/ui/menu-etapas"

const etapas = [
  { numero: 1, nome: "Identificação", href: "#capa", progresso: 0 },
  { numero: 2, nome: "Mercado", href: "#mercado", progresso: 50 },
  { numero: 3, nome: "Relatório", href: "#relatorio" },
]

describe("MenuEtapas", () => {
  it("numera as etapas e marca só a atual", () => {
    render(<MenuEtapas etapas={etapas} atual={2} />)
    const links = within(screen.getByRole("navigation", { name: "Etapas do plano" })).getAllByRole("link")
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#capa", "#mercado", "#relatorio"])
    expect(links.map((link) => link.getAttribute("aria-current"))).toEqual([null, "step", null])
    expect(screen.getByText("1. Identificação")).toBeInTheDocument()
  })

  it("diz o progresso na barra e mostra o percentual só à vista", () => {
    render(<MenuEtapas etapas={etapas} atual={2} />)
    expect(screen.getAllByRole("progressbar")).toHaveLength(2)
    expect(screen.getByRole("progressbar", { name: "Progresso da etapa Identificação" })).toHaveAttribute("aria-valuenow", "0")
    expect(screen.getByRole("progressbar", { name: "Progresso da etapa Mercado" })).toHaveAttribute("aria-valuenow", "50")
    expect(screen.getByText("50%")).toHaveAttribute("aria-hidden", "true")
  })
})

describe("GavetaEtapas", () => {
  const abrir = async () => {
    render(<GavetaEtapas etapas={etapas} atual={2}><button>Alternar tema</button></GavetaEtapas>)
    await userEvent.click(screen.getByRole("button", { name: "Abrir menu" }))
    return screen.findByRole("dialog", { name: "Etapas do plano" })
  }
  const fechou = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

  it("abre com as etapas e o controle de tema, e leva o foco para dentro", async () => {
    const gaveta = await abrir()
    expect(within(gaveta).getAllByRole("link")).toHaveLength(3)
    expect(within(gaveta).getByRole("button", { name: "Alternar tema" })).toBeInTheDocument()
    await waitFor(() => expect(gaveta).toContainElement(document.activeElement as HTMLElement))
  })

  it("Esc fecha e devolve o foco a Abrir menu", async () => {
    await abrir()
    await userEvent.keyboard("{Escape}")
    await fechou()
    await waitFor(() => expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveFocus())
  })

  it("Fechar menu fecha e devolve o foco a Abrir menu", async () => {
    await userEvent.click(within(await abrir()).getByRole("button", { name: "Fechar menu" }))
    await fechou()
    await waitFor(() => expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveFocus())
  })

  it("fecha ao escolher uma etapa", async () => {
    await userEvent.click(within(await abrir()).getByRole("link", { name: /1\. Identificação/ }))
    await fechou()
  })
})
