import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentType, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import AdministracaoLayout from "@/app/administracao/layout"
import AdministracaoPage from "@/app/administracao/page"
import EquipeLayout from "@/app/equipe/layout"
import EquipePage from "@/app/equipe/page"
import JornadaLayout from "@/app/jornada/layout"
import JornadaPage from "@/app/jornada/page"
import MentorLayout from "@/app/mentor/layout"
import MentorPage from "@/app/mentor/page"
import StartupsPage from "@/app/mentor/startups/page"
import { ComQuery } from "@/features/__tests__/com-query"
import type { Perfil } from "@/features/jornada/tipos"
import { FaixaPrototipo } from "@/features/prototipo/components/FaixaPrototipo"
import { equipesIniciais } from "@/features/prototipo/dados-iniciais"
import { criarEquipe, encerrarAcesso, entrarComo, enviar, recomecar, responder, salvarPerfil, usePrototipo } from "@/features/prototipo/store"
import type { UsuarioId } from "@/features/prototipo/tipos"

// Antes dos imports: modoDemo escolhe as telas do protótipo.
const { push, replace } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_MODO_DEMO = "1"
  return { push: vi.fn(), replace: vi.fn() }
})
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))

const SEM_EMAIL = "No protótipo, nenhum e-mail é enviado."
const pedir = vi.fn()

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal("fetch", pedir)
  recomecar()
})
afterEach(() => {
  expect(pedir).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

type Area = [ComponentType<{ children: ReactNode }>, ComponentType]
const EQUIPE: Area = [EquipeLayout, EquipePage]
const ADMINISTRACAO: Area = [AdministracaoLayout, AdministracaoPage]
const AVALIACOES: Area = [MentorLayout, MentorPage]
const JORNADA: Area = [JornadaLayout, JornadaPage]
const STARTUPS: Area = [MentorLayout, StartupsPage]

const abrir = (id: UsuarioId, [Layout, Page]: Area) => {
  entrarComo(id)
  return render(
    <ComQuery>
      <FaixaPrototipo />
      <Layout>
        <Page />
      </Layout>
    </ComQuery>,
  )
}
const botao = (nome: string) => screen.getByRole("button", { name: nome })
const clicar = (nome: string) => userEvent.click(botao(nome))
const linha = (nome: string) => screen.getByText(nome, { selector: "strong" }).closest("li")!
const confirmar = async (acao: string) => {
  await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: acao }))
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
}

const perfil: Perfil = { nome: "Marina Lopes", startup: "Horta Viva", papel: "Fundadora", cidade: "Sobral", telefone: "", maiorDeIdade: true }

describe("administração do Rafael", () => {
  it("chega com a mentora, os convites de exemplo e só a startup com equipe", () => {
    abrir("rafael", ADMINISTRACAO)
    expect(linha("Helena Prado")).toHaveTextContent("helena@exemplo.com, acompanha 1 startup")
    for (const [email, situacao] of [
      ["eletronica@exemplo.com", "Pendente"],
      ["negocios@exemplo.com", "Não enviado"],
      ["design@exemplo.com", "Vencido"],
      ["mecanica@exemplo.com", "Cancelado"],
      ["helena@exemplo.com", "Aceito"],
    ])
      expect(within(linha(email)).getByText(situacao)).toBeInTheDocument()
    expect(linha("Maré Clara")).toHaveTextContent("2 pessoas, com mentoria de Helena Prado, helena@exemplo.com")
    expect(screen.queryByText("Horta Viva")).not.toBeInTheDocument()
  })

  it("a equipe que Marina cria aparece, e o vínculo leva a startup a Helena", async () => {
    salvarPerfil("marina", perfil)
    const equipe = abrir("marina", EQUIPE)
    await clicar("Criar equipe")
    expect(await screen.findByText("Equipe em formação")).toBeInTheDocument()
    equipe.unmount()

    const administracao = abrir("rafael", ADMINISTRACAO)
    expect(linha("Horta Viva")).toHaveTextContent("1 pessoa, sem mentor")
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Mentor da Horta Viva" }), "helena")
    await clicar("Vincular mentor: Horta Viva")
    await waitFor(() => expect(linha("Horta Viva")).toHaveTextContent("com mentoria de Helena Prado"))
    expect(linha("Helena Prado")).toHaveTextContent("acompanha 2 startups")
    administracao.unmount()

    abrir("helena", STARTUPS)
    expect(screen.getAllByRole("heading", { level: 2 }).slice(-2).map((h) => h.textContent)).toEqual(["Horta Viva", "Maré Clara"])
  })

  it("o vínculo encerrado some de Startups, e Avaliações continua igual", async () => {
    const antes = abrir("helena", AVALIACOES)
    const documentos = screen.getByRole("main").textContent
    antes.unmount()

    const administracao = abrir("rafael", ADMINISTRACAO)
    await clicar("Encerrar vínculo: Maré Clara")
    await confirmar("Encerrar vínculo")
    expect(linha("Maré Clara")).toHaveTextContent("2 pessoas, sem mentor")
    expect(linha("Helena Prado")).toHaveTextContent("sem startups")
    administracao.unmount()

    const startups = abrir("helena", STARTUPS)
    expect(screen.getByText("Os vínculos são criados pela equipe do CriarCE.")).toBeInTheDocument()
    startups.unmount()
    abrir("helena", AVALIACOES)
    expect(screen.getByRole("main").textContent).toBe(documentos)
  })

  it("Rafael registra uma fase, que aparece no mapa de Caio, e depois a desfaz", async () => {
    const administracao = abrir("rafael", ADMINISTRACAO)
    await clicar("Fases: Maré Clara")
    expect(screen.getByText("Registrada por Rafael Nunes", { exact: false })).toBeInTheDocument()
    await clicar("Registrar conclusão: Business Model Canvas, Maré Clara")
    await confirmar("Registrar conclusão")
    administracao.unmount()
    const mapa = abrir("caio", JORNADA)
    expect(screen.getByText("Modelo de Negócio")).toBeInTheDocument()
    mapa.unmount()
    abrir("rafael", ADMINISTRACAO)
    await clicar("Fases: Maré Clara")
    await clicar("Desfazer: Business Model Canvas, Maré Clara")
    await confirmar("Desfazer")
    expect(usePrototipo.getState().conclusoes.caio).not.toHaveProperty("3")
  })

  it("com o acesso encerrado, Helena vê o aviso com Recomeçar à mão, e Recomeçar a traz de volta", async () => {
    const administracao = abrir("rafael", ADMINISTRACAO)
    await clicar("Encerrar acesso: Helena Prado, helena@exemplo.com")
    await confirmar("Encerrar acesso")
    expect(within(linha("Helena Prado")).getByText("Acesso encerrado")).toBeInTheDocument()
    expect(linha("Maré Clara")).toHaveTextContent("Convide um mentor para definir quem acompanha.")
    administracao.unmount()

    const inativa = abrir("helena", AVALIACOES)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Esta conta não está ativa.")
    expect(botao("Recomeçar")).toBeInTheDocument()
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
    inativa.unmount()

    recomecar()
    abrir("helena", AVALIACOES)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Avaliações")
  })

  it("sem acesso, nenhuma startup aparece com mentoria, mesmo com o vínculo no registro", () => {
    usePrototipo.setState({ mentoraAtiva: false, equipes: equipesIniciais() })
    abrir("rafael", ADMINISTRACAO)
    expect(linha("Maré Clara")).toHaveTextContent("2 pessoas, sem mentor")
    expect(screen.queryByRole("button", { name: /^Encerrar/ })).not.toBeInTheDocument()
  })

  it("o acesso encerrado em outra aba tira a tela de Helena na hora", () => {
    abrir("helena", STARTUPS)
    act(() => encerrarAcesso())
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Esta conta não está ativa.")
    expect(screen.queryByText("Maré Clara")).not.toBeInTheDocument()
  })

  it("convidar, reenviar e cancelar mostram o aviso, sem enviar nem guardar", async () => {
    abrir("rafael", ADMINISTRACAO)
    const antes = usePrototipo.getState()
    const campo = screen.getByRole("textbox", { name: "E-mail do mentor" })
    await userEvent.type(campo, "nova")
    await clicar("Convidar mentor")
    expect(await screen.findByRole("alert")).toHaveClass("text-negativo")
    expect(campo).toBeInvalid()

    // O aviso informa: não tem o tom de erro, e o campo continua válido.
    await userEvent.type(campo, "@exemplo.com")
    await clicar("Convidar mentor")
    const aviso = await screen.findByText(SEM_EMAIL)
    expect(aviso).toHaveAttribute("role", "alert")
    expect(aviso).not.toHaveClass("text-negativo")
    expect(campo).toBeValid()
    expect(campo).toHaveFocus()
    expect(campo).toHaveValue("nova@exemplo.com")

    await clicar("Reenviar: negocios@exemplo.com")
    expect(await within(linha("negocios@exemplo.com")).findByText(SEM_EMAIL)).toBeInTheDocument()

    await clicar("Cancelar: eletronica@exemplo.com")
    const dialogo = within(await screen.findByRole("dialog"))
    await userEvent.click(dialogo.getByRole("button", { name: "Cancelar convite" }))
    expect(await dialogo.findByText(SEM_EMAIL)).toBeInTheDocument()

    expect(screen.queryByText("Convite enviado.")).not.toBeInTheDocument()
    expect(usePrototipo.getState()).toBe(antes)
    expect(JSON.stringify({ ...localStorage })).not.toContain("nova@exemplo.com")
  })
})

describe("equipe da startup", () => {
  it("Caio representa a equipe com Bruna e convida sem que nada seja enviado", async () => {
    abrir("caio", EQUIPE)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Equipe da Maré Clara")
    expect(linha("Caio Torres (você)")).toHaveTextContent("Sócio fundadorRepresentante")
    expect(linha("Bruna Reis")).toHaveTextContent("Produto")
    await userEvent.type(screen.getByRole("textbox", { name: "E-mail do colega" }), "nova@exemplo.com")
    await clicar("Convidar colega")
    expect(await screen.findByText(SEM_EMAIL)).toBeInTheDocument()
    expect(screen.queryByText("nova@exemplo.com")).not.toBeInTheDocument()
  })

  it("passa a representação, sai e cria outra equipe, com os documentos de volta ao preenchimento", async () => {
    abrir("caio", EQUIPE)
    await clicar("Passar representação: Bruna Reis")
    await confirmar("Passar representação")
    expect(screen.getByRole("status")).toHaveTextContent("Bruna Reis agora representa a equipe.")
    expect(within(linha("Bruna Reis")).getByText("Representante")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Convites" })).not.toBeInTheDocument()

    await clicar("Sair da equipe")
    await confirmar("Sair da equipe")
    // O aviso é para mudanças feitas por outra pessoa.
    expect(screen.queryByText(/não participa mais/)).not.toBeInTheDocument()
    const levados = within(screen.getByRole("heading", { name: "Documentos que passam a ser da equipe" }).closest("section")!).getAllByRole("listitem")
    expect(levados.map((d) => d.textContent)).toEqual(["Plano de Negócios: Maré Clara", "Documento de Requisitos: Maré Clara", "Levantamento Técnico: Maré Clara"])

    await clicar("Criar equipe")
    expect(await screen.findByText("Equipe em formação")).toBeInTheDocument()
    expect(screen.queryByText("Bruna Reis")).not.toBeInTheDocument()
    expect(usePrototipo.getState().equipes.caio).toEqual({ colega: null, mentoria: false })
    for (const documento of Object.values(usePrototipo.getState().startups.caio.documentos)) expect(documento).toMatchObject({ situacao: "em-preenchimento", enviadoEm: null })
  })

  it("encerra a participação de Bruna e desfaz a equipe, que sai da administração", async () => {
    const equipe = abrir("caio", EQUIPE)
    await clicar("Encerrar: Bruna Reis")
    await confirmar("Encerrar participação")
    expect(screen.queryByText("Bruna Reis")).not.toBeInTheDocument()
    await clicar("Desfazer equipe")
    await confirmar("Desfazer equipe")
    expect(botao("Criar equipe")).toBeInTheDocument()
    equipe.unmount()
    abrir("rafael", ADMINISTRACAO)
    expect(screen.queryByText("Maré Clara")).not.toBeInTheDocument()
    expect(linha("Helena Prado")).toHaveTextContent("sem startups")
  })

  it("Marina passa antes pelas boas-vindas, e só o que ela começou entra na lista", async () => {
    abrir("marina", EQUIPE)
    expect(replace).toHaveBeenCalledWith("/jornada/boas-vindas")
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()

    act(() => salvarPerfil("marina", perfil))
    expect(screen.getByText("Você ainda não tem documentos. Os que a equipe criar ficam visíveis para todos.")).toBeInTheDocument()
    act(() => responder("marina", "requisitos", "objetivos", "Medir a umidade"))
    expect(screen.getByText("Documento de Requisitos: Horta Viva")).toBeInTheDocument()
    expect(screen.queryByText(/^Plano de Negócios/)).not.toBeInTheDocument()
  })
})

describe("cada pessoa na sua área", () => {
  it.each([
    ["rafael", EQUIPE],
    ["rafael", AVALIACOES],
    ["helena", ADMINISTRACAO],
    ["caio", ADMINISTRACAO],
  ] as const)("%s volta à entrada", (id, area) => {
    abrir(id, area)
    expect(replace).toHaveBeenCalledWith("/entrar")
    expect(screen.queryByRole("main")).not.toBeInTheDocument()
  })

  it("com o plano enviado, Startups mostra a mesma situação de Avaliações", () => {
    criarEquipe("marina")
    enviar("caio", "plano")
    abrir("helena", STARTUPS)
    expect(screen.getByText("Em avaliação")).toBeInTheDocument()
    expect(screen.queryByText("O conteúdo aparece aqui quando a startup enviar o documento.")).not.toBeInTheDocument()
  })
})
