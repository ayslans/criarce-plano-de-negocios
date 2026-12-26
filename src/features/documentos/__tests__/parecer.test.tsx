import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ParecerDaApi } from "@/features/documentos/components/ParecerDaApi"
import { TelaParecer } from "@/features/documentos/components/TelaParecer"
import type { Parecer } from "@/features/documentos/tipos"
import { avancoCom } from "@/features/jornada/__tests__/api-falsa"
import { comToken, responderDocumento, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const AJUSTES: Parecer = { id: "p2", resultado: "ajustes", orientacao: "Detalhe <b>o preço</b>.", prazo: "2099-01-15", autoria: "Helena Prado", data: "2027-01-05T12:00:00.000Z" }
const PRIMEIRO: Parecer = { ...AJUSTES, id: "p1", orientacao: "Inclua o público.", prazo: "2026-12-28", data: "2026-12-20T12:00:00.000Z" }
const ACEITO: Parecer = { ...AJUSTES, id: "p3", resultado: "aceito", orientacao: "Pode seguir.", prazo: null }

const SELO = { nome: "Problema e Cliente", texto: "Conquista de Problema e Cliente." }

type Props = ComponentProps<typeof TelaParecer>
const base: Props = { tipo: "plano", nome: "Marina Lopes", situacao: "ajustes", pareceres: [AJUSTES, PRIMEIRO], editar: "/planos/p1/capa", ler: "/planos/p1/relatorio" }
const abrir = (tela: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>{tela}</QueryClientProvider>)
const mostrar = (props: Partial<Props> = {}) => abrir(<TelaParecer {...base} {...props} />)
const link = (name: string) => screen.queryByRole("link", { name })

describe("tela do parecer", () => {
  it("com ajustes: o texto como foi escrito, o prazo por extenso, a ação e o histórico depois dela", () => {
    mostrar({ pareceres: [AJUSTES, { ...PRIMEIRO, id: "p1b", orientacao: "O segundo." }, PRIMEIRO] })
    expect(screen.getByText("Marina, a mentoria deixou orientações para fortalecer o documento. Leia com calma e faça os ajustes até a data indicada.")).toBeInTheDocument()
    expect(screen.getByText("Detalhe <b>o preço</b>.")).toBeInTheDocument()
    expect(screen.getByText("Faça os ajustes até 15 de janeiro de 2099.")).toBeInTheDocument()
    expect(screen.getByText("Parecer de Helena Prado, da mentoria, em 5 de janeiro de 2027")).toBeInTheDocument()
    expect(link("Fazer ajustes")).toHaveAttribute("href", "/planos/p1/capa")
    expect(link("Gerar PDF")).toHaveAttribute("href", "/planos/p1/relatorio")
    const anteriores = screen.getByRole("region", { name: "Pareceres anteriores" })
    expect(within(anteriores).getAllByRole("article").map((a) => a.textContent)).toEqual([expect.stringContaining("O segundo."), expect.stringContaining("Inclua o público.")])
    expect(link("Fazer ajustes")!.compareDocumentPosition(anteriores)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("com o prazo vencido, diz a data e mantém os ajustes", () => {
    mostrar({ pareceres: [{ ...AJUSTES, prazo: "2026-01-15" }] })
    expect(screen.getByText("O prazo era 15 de janeiro de 2026. Você ainda pode ajustar e enviar.")).toBeInTheDocument()
    expect(link("Fazer ajustes")).toBeInTheDocument()
  })

  it("durante a nova avaliação, a fala diz que o documento voltou, sem ação de ajuste", () => {
    mostrar({ situacao: "em-avaliacao" })
    expect(screen.getByText("Marina, o documento voltou para a mentoria. Assim que houver um parecer novo, ele aparece aqui.")).toBeInTheDocument()
    expect(link("Fazer ajustes")).not.toBeInTheDocument()
    expect(link("Gerar PDF")).not.toBeInTheDocument()
    expect(link("Ver documento")).toHaveAttribute("href", "/planos/p1/relatorio")
    expect(screen.queryByText(/Faça os ajustes até/)).not.toBeInTheDocument()
  })

  it("aceito: celebra, e leva à jornada ou ao documento só para leitura", () => {
    mostrar({ situacao: "aceito", pareceres: [ACEITO, AJUSTES] })
    expect(screen.getByText("Parabéns, Marina! Seu Plano de Negócios foi aceito. É uma conquista de toda a equipe.")).toBeInTheDocument()
    expect(link("Voltar à jornada")).toHaveAttribute("href", "/jornada")
    expect(link("Ver documento")).toHaveAttribute("href", "/planos/p1/relatorio")
  })

  it("aceito: o selo da fase aparece depois do parecer, com o texto da conquista, sem link", () => {
    mostrar({ situacao: "aceito", pareceres: [ACEITO], selo: SELO })
    const selo = screen.getByText(SELO.nome)
    expect(screen.getByText(SELO.texto)).toBeInTheDocument()
    expect(selo.closest("a, button")).toBeNull()
    expect(screen.getByRole("article").compareDocumentPosition(selo)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("com o documento reaberto, o selo não aparece, mesmo que o avanço ainda não tenha sido relido", () => {
    mostrar({ selo: SELO })
    expect(screen.queryByText(SELO.nome)).not.toBeInTheDocument()
  })

  it("sem nome, as falas continuam naturais", () => {
    const { unmount } = mostrar({ nome: null })
    expect(screen.getByText(/^A mentoria deixou orientações/)).toBeInTheDocument()
    unmount()
    mostrar({ nome: null, situacao: "aceito", pareceres: [ACEITO] })
    expect(screen.getByText(/^Parabéns! Seu Plano de Negócios foi aceito\./)).toBeInTheDocument()
  })
})

describe("parecer na API", () => {
  const json = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo })
  let pareceres: () => unknown
  let jornada: () => unknown
  let avanco: () => unknown

  beforeEach(async () => {
    vi.stubGlobal(
      "fetch",
      comToken((url) => {
        if (url === "/api/jornada") return jornada()
        if (/^\/api\/documentos\/(plano|requisitos|levantamento)\/pareceres$/.test(url)) return pareceres()
        if (url === "/api/jornada/avanco") return avanco()
        throw new Error(`Pedido inesperado: ${url}`)
      }),
    )
    responderToken(200)
    await renovarToken()
    responderDocumento({ situacao: "ajustes", planoId: "p1", prazo: AJUSTES.prazo, impedimento: null })
    pareceres = () => json({ pareceres: [AJUSTES, PRIMEIRO] })
    avanco = () => json(avancoCom(null, { 1: "Fundamentos de Hardware", 2: SELO.nome }))
    jornada = () => json({ jornada: { perfil: { nome: "Marina Lopes" }, trilha: null }, nomeSugerido: null, equipe: null })
  })
  afterEach(() => vi.unstubAllGlobals())

  it("mostra o último parecer, com o plano da jornada em Fazer ajustes", async () => {
    abrir(<ParecerDaApi tipo="plano" />)
    expect(await screen.findByText("Detalhe <b>o preço</b>.")).toBeInTheDocument()
    expect(link("Fazer ajustes")).toHaveAttribute("href", "/planos/p1/capa")
  })

  it("a falha de leitura não aparece como falta de parecer, e a nova tentativa funciona", async () => {
    pareceres = () => json({}, 503)
    abrir(<ParecerDaApi tipo="plano" />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar o parecer.")
    expect(screen.queryByText("Ainda não há parecer para este documento.")).not.toBeInTheDocument()
    expect(screen.queryByText("Ivo Criativo")).not.toBeInTheDocument()
    pareceres = () => json({ pareceres: [AJUSTES] })
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    expect(await screen.findByText("Detalhe <b>o preço</b>.")).toBeInTheDocument()
  })

  it("sem parecer, diz que ainda não há", async () => {
    responderDocumento({ situacao: "em-avaliacao", planoId: "p1" })
    pareceres = () => json({ pareceres: [] })
    abrir(<ParecerDaApi tipo="plano" />)
    expect(await screen.findByText("Ainda não há parecer para este documento.")).toBeInTheDocument()
    expect(link("Ver meus documentos")).toHaveAttribute("href", "/planos")
  })

  it("aceito, traz o selo da fase do plano, e a falha do avanço não esconde o parecer", async () => {
    responderDocumento({ situacao: "aceito", planoId: "p1", impedimento: null })
    pareceres = () => json({ pareceres: [ACEITO] })
    const { unmount } = abrir(<ParecerDaApi tipo="plano" />)
    expect(await screen.findByText(SELO.texto)).toBeInTheDocument()
    expect(screen.queryByText("Fundamentos de Hardware")).not.toBeInTheDocument()
    unmount()
    avanco = () => json({}, 503)
    abrir(<ParecerDaApi tipo="plano" />)
    expect(await screen.findByText("Pode seguir.")).toBeInTheDocument()
    expect(screen.queryByText(SELO.nome)).not.toBeInTheDocument()
  })

  it("a falta do nome não esconde o parecer", async () => {
    jornada = () => json({}, 503)
    abrir(<ParecerDaApi tipo="plano" />)
    expect(await screen.findByText(/^A mentoria deixou orientações/)).toBeInTheDocument()
  })

  it("no Documento de Requisitos, os endereços são os dele, e o aceite traz o selo da fase 5", async () => {
    responderDocumento({ tipo: "requisitos", situacao: "ajustes", prazo: AJUSTES.prazo })
    const { unmount } = abrir(<ParecerDaApi tipo="requisitos" />)
    expect(await screen.findByRole("link", { name: "Fazer ajustes" })).toHaveAttribute("href", "/documentos/requisitos")
    unmount()
    responderDocumento({ tipo: "requisitos", situacao: "aceito" })
    pareceres = () => json({ pareceres: [ACEITO] })
    avanco = () => json(avancoCom(null, { 2: SELO.nome, 5: "Requisitos" }))
    abrir(<ParecerDaApi tipo="requisitos" />)
    expect(await screen.findByText("Conquista de Requisitos.")).toBeInTheDocument()
    expect(screen.queryByText(SELO.nome)).not.toBeInTheDocument()
    expect(link("Ver documento")).toHaveAttribute("href", "/documentos/requisitos/relatorio")
  })

  it("o aceite do Levantamento Técnico não traz selo, e o avanço não é consultado", async () => {
    responderDocumento({ tipo: "levantamento", situacao: "aceito" })
    pareceres = () => json({ pareceres: [ACEITO] })
    avanco = () => {
      throw new Error("Sem fase, não há o que ler")
    }
    abrir(<ParecerDaApi tipo="levantamento" />)
    expect(await screen.findByText(/Seu Levantamento Técnico foi aceito/)).toBeInTheDocument()
  })
})
