import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect } from "vitest"

const nomeDe = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) =>
  el.getAttribute("aria-label") ?? el.labels?.[0]?.textContent ?? ""

/** `condicionais`: campos explicados que só aparecem em algumas situações. */
export async function verificarOrientacoes(condicionais: readonly string[] = []) {
  const cartoes = screen.getAllByRole("region").filter((r) => r.querySelector("h2"))
  expect(cartoes.length).toBeGreaterThan(0)
  for (const cartao of cartoes) {
    const titulo = cartao.querySelector("h2")!.textContent!
    const botao = within(cartao).getByRole("button", { name: /^Como (preencher|ler): / })
    await userEvent.click(botao)
    const painel = await screen.findByRole("dialog", { name: titulo })
    const campos = [...painel.querySelectorAll("dt")].map((dt) => dt.textContent!)
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    const soLeitura = botao.getAttribute("aria-label")!.startsWith("Como ler")
    const controles = soLeitura ? [] : cartao.querySelectorAll<HTMLInputElement>("input:not([type=checkbox]), select, textarea")
    const nomes = [...controles].map(nomeDe)
    for (const nome of nomes) expect(campos.some((c) => nome.startsWith(c)), `"${titulo}" sem orientação para "${nome}"`).toBe(true)
    const visivel = `${cartao.textContent} ${nomes.join(" ")}`.toLowerCase()
    for (const campo of campos.filter((c) => !condicionais.includes(c)))
      expect(visivel, `"${campo}" não existe em "${titulo}"`).toContain(campo.toLowerCase())
  }
}
