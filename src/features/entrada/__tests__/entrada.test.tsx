import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { validarEntrada } from "@/features/entrada/components/FormularioEntrada"
import { STARTUPS_PORTFOLIO } from "@/features/entrada/startups-portfolio"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

describe("validarEntrada", () => {
  it("aceita e-mail e senha preenchidos", () => {
    expect(validarEntrada("ana@startup.com.br", "segredo")).toEqual({})
  })

  it("rejeita e-mail inválido e senha vazia", () => {
    expect(validarEntrada("ana", "")).toEqual({ email: "Informe um e-mail válido.", senha: "Informe a senha." })
  })
})

describe("TelaEntrada", () => {
  beforeEach(() => push.mockClear())

  it("mostra marca, lema e assinatura institucional", () => {
    render(<TelaEntrada />)
    expect(screen.getByRole("heading", { level: 1, name: /seu plano que impulsiona o ceará/i })).toBeInTheDocument()
    expect(screen.getByAltText("CriarCE")).toBeInTheDocument()
    expect(screen.getByText("Ceará")).toHaveClass("text-verde-ceara")
    expect(screen.getByAltText(/governo do estado do ceará/i)).toBeInTheDocument()
  })

  it("lista cada startup uma vez para leitores de tela e teclado; a cópia do fluxo fica oculta e inerte", () => {
    render(<TelaEntrada />)
    const vitrine = screen.getByRole("region", { name: /startups do portfólio/i })
    expect(within(vitrine).getAllByRole("listitem")).toHaveLength(STARTUPS_PORTFOLIO.length)
    expect(within(vitrine).getAllByRole("button", { name: /safenest/i })).toHaveLength(1)
    const copia = vitrine.querySelector("ul[aria-hidden]")
    expect(copia).toHaveAttribute("inert")
    expect(copia?.querySelectorAll("li")).toHaveLength(STARTUPS_PORTFOLIO.length)
  })

  it("abre os detalhes da startup ao clicar no quadro e para o fluxo enquanto está aberto", async () => {
    render(<TelaEntrada />)
    await userEvent.click(screen.getByRole("button", { name: /safenest/i }))
    const detalhe = await screen.findByRole("dialog", { name: "Safenest" })
    expect(within(detalhe).getByText(/transporte de recém-nascidos prematuros/)).toBeInTheDocument()
    expect(within(detalhe).getByRole("img", { name: "Foto da Safenest" })).toBeInTheDocument()
    expect(document.querySelector(".vitrine-fluxo")).toHaveStyle({ animationPlayState: "paused" })
  })

  it("pausar vira faixa rolável, sem botões abaixo; retomar volta ao fluxo", async () => {
    render(<TelaEntrada />)
    await userEvent.click(screen.getByRole("button", { name: "Pausar fluxo" }))
    expect(screen.getByRole("list", { name: "Startups do portfólio" })).toHaveClass("overflow-x-auto")
    expect(screen.queryByRole("button", { name: /anterior|próximo/i })).toBeNull()
    expect(document.querySelector("ul[aria-hidden]")).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Retomar fluxo" }))
    expect(document.querySelector(".vitrine-fluxo")).toBeInTheDocument()
  })

  it("na faixa rolável, cada lado só esmaece depois do centro do primeiro ou do último quadro", async () => {
    render(<TelaEntrada />)
    await userEvent.click(screen.getByRole("button", { name: "Pausar fluxo" }))
    const faixa = screen.getByRole("list", { name: "Startups do portfólio" })
    Object.defineProperties(faixa, { scrollWidth: { value: 2000 }, clientWidth: { value: 600 } })
    Object.defineProperty(faixa.firstElementChild, "offsetWidth", { value: 300 })
    const rolarPara = (x: number) => {
      faixa.scrollLeft = x
      fireEvent.scroll(faixa)
      return [faixa.style.getPropertyValue("--borda-esq"), faixa.style.getPropertyValue("--borda-dir")]
    }
    expect(rolarPara(0)).toEqual(["0px", "3rem"])
    expect(rolarPara(149)).toEqual(["0px", "3rem"])
    expect(rolarPara(151)).toEqual(["3rem", "3rem"])
    expect(rolarPara(1251)).toEqual(["3rem", "0px"])
    expect(rolarPara(1400)).toEqual(["3rem", "0px"])
    expect(rolarPara(1249)).toEqual(["3rem", "3rem"])
  })

  it("mostra o portfólio completo em ordem alfabética", async () => {
    render(<TelaEntrada />)
    await userEvent.click(screen.getByRole("button", { name: "Ver portfólio completo" }))
    const lista = await screen.findByRole("dialog", { name: /portfólio completo · 19 startups/i })
    const nomes = within(lista).getAllByRole("listitem").map((item) => item.querySelector(".font-bold")?.textContent)
    expect(nomes).toEqual(STARTUPS_PORTFOLIO.map((s) => s.nome).sort((a, b) => a.localeCompare(b, "pt-BR")))
  })

  it("não avança com campos inválidos e anuncia os erros", async () => {
    render(<TelaEntrada />)
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }))
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getAllByRole("alert")).toHaveLength(2)
    expect(push).not.toHaveBeenCalled()
  })

  it("segue para os planos com dados válidos", async () => {
    render(<TelaEntrada />)
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@startup.com.br")
    await userEvent.type(screen.getByLabelText("Senha"), "segredo")
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }))
    expect(push).toHaveBeenCalledWith("/planos")
  })
})
