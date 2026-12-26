import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EnvioDaApi } from "@/features/documentos/components/EnvioDaApi"
import { TelaEnvio } from "@/features/documentos/components/TelaEnvio"
import { SECOES } from "@/features/documentos/secoes"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, responderDocumento, responderToken } from "@/lib/__tests__/com-token"
import { RecusaError, renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"
import { editarTexto, receberLeitura, useTextosStore } from "@/stores/useTextosStore"

vi.mock("next/navigation", () => ({ usePathname: () => "/documentos/plano/enviar", useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

type Props = ComponentProps<typeof TelaEnvio>
const MARE = { id: "p1", nome: "Maré Clara", href: "/planos/p1/capa", faltas: [] }
const ESCOLAS = { ...MARE, id: "p2", nome: "Maré Clara, versão para escolas", href: "/planos/p2/capa" }
const enviar = vi.fn(async () => undefined)
const base: Props = {
  tipo: "plano",
  nome: "Marina Lopes",
  mentor: "Helena Prado",
  representante: "Caio Reis",
  situacao: "em-preenchimento",
  impedimento: null,
  planos: [MARE],
  avisoPorEmail: false,
  enviar,
}
const novoQuery = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
const comQuery = (tela: React.ReactNode, query = novoQuery()) => render(<QueryClientProvider client={query}>{tela}</QueryClientProvider>)
const mostrar = (props: Partial<Props> = {}) => comQuery(<TelaEnvio {...base} {...props} />)
const botaoEnviar = () => screen.queryByRole("button", { name: "Enviar ao mentor" })

beforeEach(() => void enviar.mockClear())

describe("tela de envio", () => {
  it.each([
    ["sem_equipe", "O envio é feito em equipe. Crie a sua e convide uma pessoa.", "Criar equipe", "/equipe"],
    ["equipe_incompleta", "A equipe precisa de duas pessoas para enviar. Convide um colega.", "Ver equipe", "/equipe"],
    [
      "sem_mentor",
      "A equipe do CriarCE ainda vai indicar quem acompanha a sua startup. Enquanto isso, você pode revisar o plano.",
      "Continuar editando",
      "/planos/p1/capa",
    ],
    ["nao_representante", "Quem envia é Caio Reis, que representa a equipe. Avise que o plano está pronto.", "Ver equipe", "/equipe"],
  ] as const)("%s: motivo e próximo passo", (impedimento, texto, acao, destino) => {
    mostrar({ impedimento })
    expect(screen.getByText(texto)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: acao })).toHaveAttribute("href", destino)
    expect(botaoEnviar()).not.toBeInTheDocument()
  })

  it("com mais de um plano, pede a escolha antes, sem opção marcada", async () => {
    const user = userEvent.setup()
    mostrar({ planos: [MARE, ESCOLAS] })
    expect(screen.getByText("Esta escolha é definitiva. Os outros planos continuam como rascunhos.")).toBeInTheDocument()
    for (const opcao of screen.getAllByRole("radio")) expect(opcao).not.toBeChecked()
    await user.click(screen.getByRole("button", { name: "Continuar" }))
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha um plano para continuar.")
    await user.click(screen.getByRole("radio", { name: ESCOLAS.nome }))
    await user.click(screen.getByRole("button", { name: "Continuar" }))
    expect(screen.getByRole("heading", { name: "Enviar para avaliação?" })).toBeInTheDocument()
    expect(screen.getByText(ESCOLAS.nome)).toBeInTheDocument()
    await user.click(botaoEnviar()!)
    expect(enviar).toHaveBeenCalledWith("p2")
  })

  it("lista o que falta, com um link por item, sem o botão de envio", () => {
    mostrar({ planos: [{ ...MARE, faltas: [{ nome: "Sumário: Resumo do negócio", href: "/planos/p1/sumario" }] }] })
    expect(screen.getByRole("link", { name: "Sumário: Resumo do negócio" })).toHaveAttribute("href", "/planos/p1/sumario")
    expect(botaoEnviar()).not.toBeInTheDocument()
  })

  it("explica a pausa e o que será lido, e só promete e-mail quando ele sai", () => {
    const { unmount } = mostrar()
    expect(screen.getByText(/O essencial do seu plano está preenchido, Marina\. Revise com calma e, quando quiser, envie para Helena Prado\./)).toBeInTheDocument()
    expect(screen.getByText("Helena Prado recebe o documento para avaliar, com os dados dos empreendedores.")).toBeInTheDocument()
    expect(screen.getByText("A edição fica pausada para toda a equipe durante a avaliação.")).toBeInTheDocument()
    expect(screen.queryByText(/e-mail/)).not.toBeInTheDocument()
    unmount()
    mostrar({ avisoPorEmail: true })
    expect(screen.getByText("Você recebe um e-mail quando o parecer chegar.")).toBeInTheDocument()
  })

  it("mostra a recusa e mantém a confirmação na tela", async () => {
    mostrar({ enviar: vi.fn(async () => Promise.reject(new RecusaError("Um colega atualizou o plano. Confira o texto e envie de novo."))) })
    await userEvent.click(botaoEnviar()!)
    expect(await screen.findByRole("alert")).toHaveTextContent("Um colega atualizou o plano. Confira o texto e envie de novo.")
    expect(botaoEnviar()).toBeEnabled()
  })

  it("depois do envio, a fala leva a outro documento", () => {
    mostrar({ situacao: "em-avaliacao" })
    expect(screen.getByText("Documento enviado! Enquanto a avaliação acontece, você pode seguir em outro documento.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ver meus documentos" })).toHaveAttribute("href", "/planos")
  })

  it("nos outros dois documentos, os textos dizem documento, e a fala conta as seis seções", () => {
    const requisitos = { tipo: "requisitos" as const, planos: [{ id: "requisitos", nome: "Documento de Requisitos", href: "/documentos/requisitos", faltas: [] }] }
    const { unmount } = mostrar(requisitos)
    expect(screen.getByText("As seis seções estão preenchidas, Marina. Revise com calma e, quando quiser, envie para Helena Prado.")).toBeInTheDocument()
    expect(screen.getByText("Helena Prado recebe o documento para avaliar.")).toBeInTheDocument()
    unmount()
    const semMentor = mostrar({ ...requisitos, impedimento: "sem_mentor" })
    expect(screen.getByText("Marina, o seu documento continua aberto para edição.")).toBeInTheDocument()
    expect(screen.getByText("A equipe do CriarCE ainda vai indicar quem acompanha a sua startup. Enquanto isso, você pode revisar o documento.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Continuar editando" })).toHaveAttribute("href", "/documentos/requisitos")
    semMentor.unmount()
    mostrar({ ...requisitos, impedimento: "nao_representante" })
    expect(screen.getByText("Quem envia é Caio Reis, que representa a equipe. Avise que o documento está pronto.")).toBeInTheDocument()
  })

  it("sem nome, a fala continua natural", () => {
    mostrar({ nome: null, impedimento: "sem_mentor" })
    expect(screen.getByText("O seu plano continua aberto para edição.")).toBeInTheDocument()
  })
})

const DOC = "00000000-0000-4000-8000-000000000001"
const planoCompleto = (id: string, nome: string) => {
  const p = { ...planoPadrao(nome), id }
  return {
    ...p,
    capa: { ...p.capa, empresa: nome },
    sumario: { ...p.sumario, resumoNegocio: "Boias" },
    financeiro: {
      ...p.financeiro,
      investimentoFixo: { ...p.financeiro.investimentoFixo, moveis: { ...p.financeiro.investimentoFixo.moveis, itens: [{ descricao: "Bancada", valor: 900 }] } },
      faturamento: { ...p.financeiro.faturamento, produtos: [{ descricao: "Boia" }] },
      custosFixos: { ...p.financeiro.custosFixos, agua: 80 },
    },
  }
}
const json = (corpo: unknown, status = 200, headers: Record<string, string> = {}) => ({ ok: status < 400, status, headers: new Headers(headers), json: async () => corpo })
const ABERTO = { mentor: "Helena Prado", representante: "Marina Lopes", impedimento: null }
const ENVIADO = { ...ABERTO, tipo: "plano", situacao: "em-avaliacao", planoId: "p1", enviadoEm: "2026-12-25T12:00:00Z", prazo: null }

describe("envio na API", () => {
  let versao: number
  let planos: { id: string }[]
  let responder: () => unknown
  const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<unknown> => {
    if (url === "/api/jornada") return json({ jornada: { perfil: { nome: "Marina Lopes" }, trilha: null }, nomeSugerido: null, equipe: null })
    if (url === "/api/documentos/plano/envio" && init?.method === "POST") return responder()
    if (url === "/api/plans") return json(planos)
    const plano = planos.find(({ id }) => url === `/api/plans/${id}`)
    return plano ? json(plano, 200, { "plano-versao": `${DOC}.${versao}` }) : json({}, 404)
  })
  const envios = () => fetchMock.mock.calls.filter(([url]) => url.endsWith("/envio")).map(([, init]) => init as { headers: Record<string, string>; body: string })
  const chaves = () => envios().map(({ headers }) => headers["idempotency-key"])

  beforeEach(async () => {
    vi.stubGlobal("fetch", comToken(fetchMock as never))
    responderToken(200)
    responderDocumento(ABERTO)
    await renovarToken()
    fetchMock.mockClear()
    usePlanStore.setState(usePlanStore.getInitialState())
    versao = 3
    planos = [planoCompleto("p1", "Maré Clara")]
    responder = () => json(ENVIADO, 201)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("envia a versão lida e mostra o documento enviado", async () => {
    comQuery(<EnvioDaApi tipo="plano" />)
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
    expect(JSON.parse(envios()[0].body)).toEqual({ planoId: "p1", versao: `${DOC}.3` })
  })

  it("o avanço já lido é relido depois do envio, para o mapa não pedir que a pessoa continue o plano", async () => {
    const query = novoQuery()
    const reler = vi.fn(async () => "novo")
    query.setQueryDefaults(["avanco"], { queryFn: reler })
    query.setQueryData(["avanco"], "antigo")
    comQuery(<EnvioDaApi tipo="plano" />, query)
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    await screen.findByText(/Documento enviado!/)
    await vi.waitFor(() => expect(query.getQueryData(["avanco"])).toBe("novo"))
    expect(reler).toHaveBeenCalledTimes(1)
  })

  it("sem resposta, repete com a mesma chave", async () => {
    responder = () => Promise.reject(new TypeError("Failed to fetch"))
    comQuery(<EnvioDaApi tipo="plano" />)
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível confirmar o envio. Confira a conexão e tente novamente.")
    responder = () => json({ erro: "Aguarde.", motivo: null }, 409, { "retry-after": "1" })
    await userEvent.click(screen.getByRole("button", { name: "Enviar ao mentor" }))
    await vi.waitFor(() => expect(envios()).toHaveLength(2))
    await vi.waitFor(() => expect(botaoEnviar()).not.toHaveAttribute("aria-disabled", "true"))
    responder = () => json(ENVIADO, 201)
    await userEvent.click(screen.getByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
    expect(new Set(chaves()).size).toBe(1)
  })

  it("se um colega atualizou o plano, relê e pede nova confirmação, com outra chave", async () => {
    responder = () => json({ erro: "Um colega atualizou o plano. Confira o texto e envie de novo.", motivo: "documento_alterado" }, 409)
    comQuery(<EnvioDaApi tipo="plano" />)
    const botao = await screen.findByRole("button", { name: "Enviar ao mentor" })
    versao = 4
    await userEvent.click(botao)
    expect(await screen.findByRole("alert")).toHaveTextContent("Um colega atualizou o plano.")
    responder = () => json(ENVIADO, 201)
    await userEvent.click(screen.getByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
    expect(JSON.parse(envios()[1].body).versao).toBe(`${DOC}.4`)
    expect(new Set(chaves()).size).toBe(2)
  })

  it("nas outras recusas, passa a mostrar o motivo", async () => {
    responder = () => {
      responderDocumento({ ...ABERTO, mentor: null, impedimento: "sem_mentor" })
      return json({ erro: "Ainda não há quem avalie.", motivo: "sem_mentor" }, 409)
    }
    comQuery(<EnvioDaApi tipo="plano" />)
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/A equipe do CriarCE ainda vai indicar/)).toBeInTheDocument()
  })

  it("depois do primeiro envio, só o plano da jornada é lido", async () => {
    planos = [planoCompleto("p1", "Maré Clara"), planoCompleto("p2", "Outro")]
    responderDocumento({ ...ABERTO, situacao: "ajustes", planoId: "p2", prazo: "2099-01-15" })
    comQuery(<EnvioDaApi tipo="plano" />)
    expect(await screen.findByRole("button", { name: "Enviar ao mentor" })).toBeInTheDocument()
    expect(screen.queryByRole("radio")).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain("/api/plans")
  })

  it("com texto que só existe nesta aba, leva ao plano em vez de enviar", async () => {
    const plano = planoCompleto("p1", "Maré Clara")
    usePlanStore.getState().hidratar({ ...plano, versao: `${DOC}.3` } as never)
    usePlanStore.getState().atualizarSecao("capa", { empresa: "Só aqui", cliente: "" })
    comQuery(<EnvioDaApi tipo="plano" />)
    expect(await screen.findByText(/tem texto que ainda não foi salvo\./)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Abrir o plano" })).toHaveAttribute("href", "/planos/p1/capa")
    expect(botaoEnviar()).not.toBeInTheDocument()
  })

  it("o que falta salvar em um documento de texto não impede o envio do plano", async () => {
    receberLeitura({ tipo: "requisitos", versao: `${DOC}.3`, atualizadoEm: null, secoes: Object.fromEntries(SECOES.requisitos.map(({ campo }) => [campo, ""])) } as never)
    editarTexto("requisitos", "objetivos", "a".repeat(10_001))
    comQuery(<EnvioDaApi tipo="plano" />)
    expect(await screen.findByRole("button", { name: "Enviar ao mentor" })).toBeInTheDocument()
    useTextosStore.setState(useTextosStore.getInitialState())
  })

  it("com o plano da jornada definido, o que falta salvar em outro plano não impede o envio", async () => {
    responderDocumento({ ...ABERTO, planoId: "p1", situacao: "ajustes", prazo: "2099-01-15" })
    usePlanStore.getState().hidratar({ ...planoCompleto("p2", "Outra"), versao: `${DOC}.3` } as never)
    usePlanStore.getState().atualizarSecao("capa", { empresa: "Só aqui", cliente: "" })
    comQuery(<EnvioDaApi tipo="plano" />)
    expect(await screen.findByRole("button", { name: "Enviar ao mentor" })).toBeInTheDocument()
  })

  it("o que um colega enviou aparece ao voltar para a aba", async () => {
    comQuery(<EnvioDaApi tipo="plano" />)
    await screen.findByRole("button", { name: "Enviar ao mentor" })
    responderDocumento(ENVIADO)
    await act(async () => (focusManager.setFocused(false), focusManager.setFocused(true)))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
  })
})

describe("envio dos documentos de texto na API", () => {
  const PREENCHIDAS = Object.fromEntries(SECOES.requisitos.map(({ campo }) => [campo, `Texto de ${campo}`]))
  let numero: number
  let secoes: Record<string, string>
  let gravar: () => unknown
  let responder: () => unknown
  const lido = () => ({ tipo: "requisitos", versao: numero > 0 ? `${DOC}.${numero}` : null, atualizadoEm: null, secoes })
  const pedidos = vi.fn(async (url: string, init?: RequestInit): Promise<unknown> => {
    if (url === "/api/jornada") return json({ jornada: { perfil: { nome: "Marina Lopes" }, trilha: null }, nomeSugerido: null, equipe: null })
    if (url === "/api/documentos/requisitos/envio") return responder()
    if (init?.method === "PATCH") return gravar()
    if (url === "/api/documentos/requisitos") return json(lido())
    throw new Error(`Pedido inesperado: ${url}`)
  })
  const envios = () => pedidos.mock.calls.filter(([url]) => url.endsWith("/envio")).map(([, init]) => JSON.parse(String(init!.body)))
  const abrir = () => comQuery(<EnvioDaApi tipo="requisitos" />)

  beforeEach(async () => {
    vi.stubGlobal("fetch", comToken(pedidos as never))
    responderToken(200)
    responderDocumento({ ...ABERTO, tipo: "requisitos", situacao: "em-preenchimento" })
    await renovarToken()
    pedidos.mockClear()
    usePlanStore.setState(usePlanStore.getInitialState())
    useTextosStore.setState(useTextosStore.getInitialState())
    numero = 3
    secoes = PREENCHIDAS
    gravar = () => {
      numero++
      secoes = { ...secoes, objetivos: "Só aqui" }
      return json(lido())
    }
    responder = () => json({ ...ENVIADO, tipo: "requisitos", planoId: null }, 201)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("envia só a versão lida, e o plano não é consultado", async () => {
    abrir()
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
    expect(envios()).toEqual([{ versao: `${DOC}.3` }])
  })

  it("cada seção vazia tem o link do campo dela, sem o botão de envio", async () => {
    secoes = { ...PREENCHIDAS, entregas: "  ", escopoNegativo: "" }
    abrir()
    expect(await screen.findByRole("link", { name: "Entregas" })).toHaveAttribute("href", "/documentos/requisitos#entregas")
    expect(screen.getByRole("link", { name: "Escopo negativo" })).toHaveAttribute("href", "/documentos/requisitos#escopoNegativo")
    expect(screen.queryByRole("link", { name: "Objetivos" })).not.toBeInTheDocument()
    expect(botaoEnviar()).not.toBeInTheDocument()
  })

  it("sem nada escrito, lista as seis seções", async () => {
    numero = 0
    secoes = Object.fromEntries(SECOES.requisitos.map(({ campo }) => [campo, ""]))
    abrir()
    await screen.findByRole("link", { name: "Objetivos" })
    for (const { titulo } of SECOES.requisitos) expect(screen.getByRole("link", { name: titulo })).toBeInTheDocument()
  })

  it("o texto por salvar vai antes, e a versão enviada é a que o inclui", async () => {
    receberLeitura(lido() as never)
    editarTexto("requisitos", "objetivos", "Só aqui")
    abrir()
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
    expect(envios()).toEqual([{ versao: `${DOC}.4` }])
  })

  it("com texto que não pôde ser salvo, leva ao documento em vez de enviar", async () => {
    receberLeitura(lido() as never)
    editarTexto("requisitos", "objetivos", "Só aqui")
    gravar = () => json({ erro: "x", motivo: "secao_alterada" }, 409)
    abrir()
    expect(await screen.findByRole("heading", { name: "Falta salvar o seu texto" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Abrir o documento" })).toHaveAttribute("href", "/documentos/requisitos")
    expect(botaoEnviar()).not.toBeInTheDocument()
  })

  it("o que falta salvar no Levantamento Técnico ou em um plano não impede este envio", async () => {
    receberLeitura({ ...lido(), tipo: "levantamento", secoes: Object.fromEntries(SECOES.levantamento.map(({ campo }) => [campo, ""])) } as never)
    editarTexto("levantamento", "contexto", "a".repeat(10_001))
    usePlanStore.getState().hidratar({ ...planoCompleto("p1", "Maré Clara"), versao: `${DOC}.3` } as never)
    usePlanStore.getState().atualizarSecao("capa", { empresa: "Só aqui", cliente: "" })
    abrir()
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
  })

  it("com novos ajustes e a tela ainda aberta, o mesmo texto vai com outra chave", async () => {
    abrir()
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    await screen.findByText(/Documento enviado!/)
    responderDocumento({ ...ABERTO, tipo: "requisitos", situacao: "ajustes", prazo: "2099-01-15" })
    await act(async () => (focusManager.setFocused(false), focusManager.setFocused(true)))
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao mentor" }))
    await screen.findByText(/Documento enviado!/)
    const chaves = pedidos.mock.calls.filter(([url]) => url.endsWith("/envio")).map(([, init]) => (init!.headers as Record<string, string>)["idempotency-key"])
    expect(new Set(chaves).size).toBe(2)
  })

  it("se um colega atualizou o documento, relê e envia a versão nova", async () => {
    responder = () => json({ erro: "Um colega atualizou o documento. Confira o texto e envie de novo.", motivo: "documento_alterado" }, 409)
    abrir()
    const botao = await screen.findByRole("button", { name: "Enviar ao mentor" })
    numero = 4
    await userEvent.click(botao)
    expect(await screen.findByRole("alert")).toHaveTextContent("Um colega atualizou o documento.")
    responder = () => json({ ...ENVIADO, tipo: "requisitos", planoId: null }, 201)
    await userEvent.click(screen.getByRole("button", { name: "Enviar ao mentor" }))
    expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
    expect(envios()[1]).toEqual({ versao: `${DOC}.4` })
  })
})
