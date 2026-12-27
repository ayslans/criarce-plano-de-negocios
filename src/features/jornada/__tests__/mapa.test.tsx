import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import MapaPage from "@/app/jornada/page"
import { atender, avanco, avancoCom, fetchMock, jornada, resposta, servidor } from "@/features/jornada/__tests__/api-falsa"
import { JornadaDaConta } from "@/features/jornada/components/JornadaDaConta"
import { FASES } from "@/features/jornada/fases"
import { comToken, responderToken } from "@/lib/__tests__/com-token"

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))

beforeEach(() => {
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  fetchMock.mockReset().mockImplementation(atender)
  replace.mockReset()
  avanco.atual = avancoCom({ tipo: "comecar", fase: 2, documento: "plano", prazo: null })
  Object.assign(servidor, { jornada: { ...jornada, trilha: "ideacao" }, nomeSugerido: null, equipe: null })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

// As repetições continuam, só que sem espera.
const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <JornadaDaConta>
        <MapaPage />
      </JornadaDaConta>
    </QueryClientProvider>,
  )
const abrirMapa = async () => {
  abrir()
  return within((await screen.findAllByRole("list"))[0]).getAllByRole("listitem")
}

const fala = () => screen.getByText("Ivo Criativo").nextElementSibling

it("mostra as 11 fases na ordem", async () => {
  const fases = await abrirMapa()
  expect(fases).toHaveLength(11)
  expect(fases.map((fase) => within(fase).getByRole("heading").textContent)).toEqual(FASES.map(({ titulo }) => titulo))
})

it("as fases 2, 3, 4, 10 e 11 levam aos planos da conta, e a 5, ao Documento de Requisitos", async () => {
  const fases = await abrirMapa()
  const destinos = fases.flatMap((fase, i) => within(fase).queryAllByRole("link").map((link) => [i + 1, link.getAttribute("href")]))
  expect(destinos).toEqual([2, 3, 4, 5, 10, 11].map((numero) => [numero, numero === 5 ? "/documentos/requisitos" : "/planos"]))
  expect(within(fases[4]).getByRole("link", { name: "Abrir Documento de Requisitos" })).toBeInTheDocument()
})

it("cumprimenta pelo nome, mostra a startup e a trilha, e permite editar as duas escolhas", async () => {
  await abrirMapa()
  await screen.findByRole("region", { name: "Próximo passo" })
  expect(fala()).toHaveTextContent("Olá, Marina! O seu próximo passo está logo abaixo. As outras fases continuam abertas.")
  expect(
    screen.getByText("Horta Viva, na trilha Ideação e Desenvolvimento. O avanço vem do parecer da mentoria e do registro da equipe do CriarCE."),
  ).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Editar perfil" })).toHaveAttribute("href", "/jornada/boas-vindas")
  expect(screen.getByRole("link", { name: "Trocar trilha" })).toHaveAttribute("href", "/jornada/trilha")
  expect(screen.getByRole("link", { name: "Equipe" })).toHaveAttribute("href", "/equipe")
  expect(replace).not.toHaveBeenCalled()
})

describe("avanço", () => {
  const passo = () => screen.findByRole("region", { name: "Próximo passo" })
  const etiquetas = () => within(screen.getAllByRole("list")[0]).getAllByRole("listitem").map((fase) => /Próximo passo|Concluída|Com verificação|Com validação/.exec(fase.textContent!)?.[0] ?? "")

  it("mostra Ivo, próximo passo, fases e selos, nesta ordem", async () => {
    avanco.atual = avancoCom({ tipo: "comecar", fase: 2, documento: "plano", prazo: null }, { 1: "Fundamentos de Hardware", 7: "Forma e Mecânica" })
    await abrirMapa()
    const selos = await screen.findByRole("region", { name: "Selos conquistados" })
    const partes = [screen.getByText("Ivo Criativo"), screen.getByRole("heading", { level: 1 }), await passo(), screen.getAllByRole("list")[0], selos]
    for (const [i, parte] of partes.slice(1).entries()) expect(partes[i].compareDocumentPosition(parte)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(within(selos).getAllByRole("listitem").map((selo) => selo.textContent)).toEqual([
      "Fundamentos de HardwareConquista de Fundamentos de Hardware.",
      "Forma e MecânicaConquista de Forma e Mecânica.",
    ])
    expect(within(selos).queryByRole("link")).not.toBeInTheDocument()
  })

  it("Concluída toma o lugar da verificação, Próximo passo aparece uma vez, e fase aberta fica sem etiqueta nova", async () => {
    avanco.atual = avancoCom({ tipo: "comecar", fase: 2, documento: "plano", prazo: null }, { 1: "Fundamentos de Hardware", 7: "Forma e Mecânica" })
    await abrirMapa()
    await passo()
    expect(etiquetas()).toEqual(["Concluída", "Próximo passo", "", "", "", "Com verificação", "Concluída", "Com validação", "", "", ""])
    for (const fase of within(screen.getAllByRole("list")[0]).getAllByRole("listitem")) expect(fase).not.toHaveTextContent(/bloquead/i)
  })

  it("sem selo, a seção de selos não aparece", async () => {
    await abrirMapa()
    await passo()
    expect(screen.queryByText("Selos conquistados")).not.toBeInTheDocument()
  })

  it.each([
    ["parecer", { tipo: "parecer", fase: 2, documento: "plano", prazo: "2099-01-15" }, "O parecer do seu Plano de Negócios chegou, com orientações para os ajustes.", "Ver parecer", "/documentos/plano/parecer"],
    ["continuar", { tipo: "continuar", fase: 2, documento: "plano", prazo: null }, "O seu Plano de Negócios está em preenchimento.", "Continuar", "/planos"],
    ["comecar", { tipo: "comecar", fase: 2, documento: "plano", prazo: null }, "O seu primeiro documento é o Plano de Negócios.", "Começar", "/planos"],
  ] as const)("%s: o texto, a fase e a ação da vez", async (_, proximo, texto, acao, destino) => {
    avanco.atual = avancoCom(proximo)
    await abrirMapa()
    const bloco = within(await passo())
    expect(bloco.getByText(texto)).toBeInTheDocument()
    expect(bloco.getByText("Fase 2, Descoberta do problema e do cliente")).toBeInTheDocument()
    expect(bloco.getByRole("link", { name: acao })).toHaveAttribute("href", destino)
    expect(bloco.queryByText("Faça os ajustes até 15 de janeiro de 2099.") !== null).toBe(proximo.tipo === "parecer")
  })

  it.each([
    [{ tipo: "comecar", fase: 5, documento: "requisitos", prazo: null }, "O próximo é o Documento de Requisitos.", "Fase 5, Levantamento de Requisitos", "Começar", "/documentos/requisitos"],
    [{ tipo: "continuar", fase: 5, documento: "requisitos", prazo: null }, "O seu Documento de Requisitos está em preenchimento.", "Fase 5, Levantamento de Requisitos", "Continuar", "/documentos/requisitos"],
    [
      { tipo: "parecer", fase: null, documento: "levantamento", prazo: "2099-01-15" },
      "O parecer do seu Levantamento Técnico chegou, com orientações para os ajustes.",
      "Levantamento Técnico",
      "Ver parecer",
      "/documentos/levantamento/parecer",
    ],
  ] as const)("nos outros dois documentos, o texto, a fase ou o nome, e a ação: %o", async (proximo, texto, lugar, acao, destino) => {
    avanco.atual = avancoCom(proximo)
    await abrirMapa()
    const bloco = within(await passo())
    expect(bloco.getByText(texto)).toBeInTheDocument()
    expect(bloco.getByText(lugar)).toBeInTheDocument()
    expect(bloco.getByRole("link", { name: acao })).toHaveAttribute("href", destino)
    expect(etiquetas()[4]).toBe(proximo.fase ? "Próximo passo" : "")
  })

  it("quando depende do CriarCE, diz quem registra, sem ação", async () => {
    avanco.atual = avancoCom({ tipo: "criarce", fase: 3, documento: null, prazo: null }, { 1: "Fundamentos de Hardware", 2: "Problema e Cliente" })
    await abrirMapa()
    const bloco = within(await passo())
    expect(bloco.getByText("A equipe do CriarCE registra esta conclusão.")).toBeInTheDocument()
    expect(bloco.getByText("Fase 3, Business Model Canvas")).toBeInTheDocument()
    expect(bloco.queryByRole("link")).not.toBeInTheDocument()
    expect(etiquetas()[2]).toBe("Próximo passo")
  })

  it("com as 11 concluídas, diz isso no lugar do próximo passo", async () => {
    avanco.atual = avancoCom(null, Object.fromEntries(FASES.map((_, i) => [i + 1, `Selo ${i + 1}`])))
    await abrirMapa()
    expect(await screen.findByText("Você concluiu as 11 fases da jornada.")).toBeInTheDocument()
    expect(screen.queryByText("Próximo passo")).not.toBeInTheDocument()
    expect(fala()).toHaveTextContent("Olá, Marina! Estas são as 11 fases até o DemoDay.")
  })

  it("sem próximo passo e com fase aberta, o bloco não aparece, e nada diz que terminou", async () => {
    avanco.atual = avancoCom(null, { 1: "Fundamentos de Hardware" })
    await abrirMapa()
    await screen.findByText("Selos conquistados")
    expect(screen.queryByText("Próximo passo")).not.toBeInTheDocument()
    expect(screen.queryByText("Você concluiu as 11 fases da jornada.")).not.toBeInTheDocument()
    expect(fala()).not.toHaveTextContent("próximo passo")
  })

  it("se só o avanço falhar, as fases continuam, sem etiqueta de avanço, e a nova tentativa recupera, com o foco no próximo passo", async () => {
    fetchMock.mockImplementation(async (url, init) => (url === "/api/jornada/avanco" ? resposta(503) : atender(url, init)))
    expect(await abrirMapa()).toHaveLength(11)
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar o seu avanço.")
    expect(etiquetas().filter((e) => e === "Próximo passo" || e === "Concluída")).toEqual([])
    expect(screen.queryByText("Selos conquistados")).not.toBeInTheDocument()
    expect(fala()).not.toHaveTextContent("próximo passo")
    fetchMock.mockImplementation(atender)
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    expect(await passo()).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    await waitFor(() => expect(document.activeElement).toContainElement(screen.getByRole("region", { name: "Próximo passo" })))
  })

  it("enquanto o avanço não chega, as fases já aparecem e nada diz que falhou", async () => {
    fetchMock.mockImplementation(async (url, init) => (url === "/api/jornada/avanco" ? new Promise(() => {}) : atender(url, init)))
    expect(await abrirMapa()).toHaveLength(11)
    expect(screen.getByRole("status")).toHaveTextContent("Carregando o seu avanço")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})

it.each([
  ["sem perfil", null, "/jornada/boas-vindas"],
  ["sem trilha", jornada, "/jornada/trilha"],
])("%s, leva à etapa que falta sem mostrar o mapa", async (_caso, gravada, destino) => {
  servidor.jornada = gravada
  abrir()
  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(destino))
  expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  expect(screen.queryByRole("list")).not.toBeInTheDocument()
})

it("com o servidor fora do ar, mostra o erro e não redireciona", async () => {
  fetchMock.mockImplementation(async () => resposta(503))
  abrir()
  expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar sua jornada.")
  expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeInTheDocument()
  expect(replace).not.toHaveBeenCalled()
})
