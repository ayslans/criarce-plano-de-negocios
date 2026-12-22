import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { planoPadrao } from "@/features/plano/schema"
import { usePlanStore } from "@/stores/usePlanStore"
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

  it("oferece só a entrada com Google, sem campos de e-mail e senha", () => {
    render(<TelaEntrada />)
    expect(screen.getByRole("link", { name: "Entrar com Google" })).toHaveAttribute("href", "/auth/google")
    expect(screen.queryByLabelText("E-mail")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Senha")).not.toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it.each([
    ["cancelado", "Login cancelado."],
    ["tente-novamente", "Não foi possível entrar. Tente novamente."],
    ["email", "Confirme o e-mail da sua conta Google antes de entrar."],
    ["conta", "Este e-mail já está ligado a outra conta Google. Fale com a equipe do CriarCE."],
  ])("erro=%s aparece como alerta", (erro, mensagem) => {
    render(<TelaEntrada erro={erro} />)
    expect(screen.getByRole("alert")).toHaveTextContent(mensagem)
  })

  it.each(["outro", "toString"])("erro=%s não mostra nada", (erro) => {
    render(<TelaEntrada erro={erro} />)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})

const editarSemSalvar = (store: typeof usePlanStore) => {
  const plano = { ...planoPadrao("Teste"), id: "p1" }
  store.getState().hidratar(plano)
  store.getState().atualizarSecao("capa", { ...plano.capa, empresa: "Pendente" })
}

describe("TelaEntrada com alterações não salvas", () => {
  afterEach(() => usePlanStore.setState(usePlanStore.getInitialState()))

  it("sem pendências, o Google abre na mesma aba e não há aviso", () => {
    render(<TelaEntrada />)
    expect(screen.getByRole("link", { name: "Entrar com Google" })).not.toHaveAttribute("target")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Voltar ao plano" })).not.toBeInTheDocument()
  })

  it("com pendências, avisa e nenhum caminho do login descarta o texto nesta aba", () => {
    editarSemSalvar(usePlanStore)
    render(<TelaEntrada />)
    expect(screen.getByRole("alert")).toHaveTextContent("Sua sessão expirou e há alterações não salvas.")
    for (const nome of ["Entrar com Google", "Entrar em outra aba"]) {
      const link = screen.getByRole("link", { name: nome })
      expect(link).toHaveAttribute("href", "/auth/google")
      expect(link).toHaveAttribute("target", "_blank")
      expect(link).toHaveAttribute("rel", "noopener")
    }
    expect(screen.getByRole("link", { name: "Voltar ao plano" })).toHaveAttribute("href", "/planos/p1/capa")
  })

  it("o HTML do servidor não depende da store, para a hidratação não divergir", () => {
    editarSemSalvar(usePlanStore)
    const html = renderToString(<TelaEntrada />)
    expect(html).not.toContain("alterações não salvas")
    expect(html).not.toContain('target="_blank" rel="noopener"')
  })
})

describe("TelaEntrada em modo demonstração", () => {
  beforeEach(() => {
    push.mockClear()
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    vi.resetModules()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  const renderizarDemo = async () => {
    const { TelaEntrada: Demo } = await import("@/features/entrada/components/TelaEntrada")
    render(<Demo />)
  }

  it("não avança com campos inválidos e anuncia os erros", async () => {
    await renderizarDemo()
    expect(screen.queryByRole("link", { name: "Entrar com Google" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }))
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getAllByRole("alert")).toHaveLength(2)
    expect(push).not.toHaveBeenCalled()
  })

  it("com alterações não salvas continua só o formulário", async () => {
    const { usePlanStore: store } = await import("@/stores/usePlanStore")
    editarSemSalvar(store)
    await renderizarDemo()
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Voltar ao plano" })).not.toBeInTheDocument()
  })

  it("segue para os planos com dados válidos", async () => {
    await renderizarDemo()
    await userEvent.type(screen.getByLabelText("E-mail"), "ana@startup.com.br")
    await userEvent.type(screen.getByLabelText("Senha"), "segredo")
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }))
    expect(push).toHaveBeenCalledWith("/planos")
  })
})
