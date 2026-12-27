import { vi } from "vitest"
import type { Gravacao, Historico, Item, Lista, Oferta } from "@/features/lista/tipos"

export const ID_SENSOR = "a".repeat(32)
export const ID_PLACA = "b".repeat(32)

export const oferta = (loja: string, precoCentavos: number, link = `https://${loja.toLowerCase()}.example/p`): Oferta => ({ loja, produto: `Produto da ${loja}`, precoCentavos, moeda: "BRL", link })

export const item = (id: string, nome: string, mudanca: Partial<Item> = {}): Item => ({
  id,
  item: nome,
  quantidade: 1,
  especificacoes: "",
  referencia: "",
  pesquisadoEm: null,
  ofertas: [],
  ...mudanca,
})

export const SENSOR = item(ID_SENSOR, "Sensor", { quantidade: 4, pesquisadoEm: "2027-01-05T15:00:00.000Z", ofertas: [oferta("Alfa", 1890), oferta("Beta", 2450)] })
export const PLACA = item(ID_PLACA, "Placa")

type Resposta = { status: number; corpo?: unknown; retryAfter?: string }
type Atender = (init: RequestInit) => Resposta | Promise<Resposta>

const produto = ({ item, especificacoes, referencia }: Pick<Item, "item" | "especificacoes" | "referencia">) => JSON.stringify([item, especificacoes, referencia])

/** Guarda a lista como a API: cada mudança é uma versão, e mudar o produto retira as ofertas. */
export const servidor = {
  lista: null as unknown as Lista,
  assistente: { disponivel: true, consentido: true },
  historicos: {} as Record<string, Historico>,
  acesso: true,
  /** Resposta da próxima vez que a rota for pedida, no lugar da normal. */
  proximas: {} as Record<string, Atender[]>,
  /** Ofertas por item. Sem elas, a pesquisa não acha nada. */
  precos: {} as Record<string, Oferta[]>,
}

export const BASE = "/api/mentor/startups/mare/lista"
const naVersao = (itens: Item[]) => (servidor.lista = { ...servidor.lista, versao: (servidor.lista.versao ?? 0) + 1, itens })

export function reiniciar(...itens: Item[]) {
  servidor.lista = { startup: "Maré Clara", versao: itens.length > 0 ? 1 : null, itens, enviadaEm: null }
  servidor.assistente = { disponivel: true, consentido: true }
  Object.assign(servidor, { historicos: {}, proximas: {}, precos: {}, acesso: true })
  pedidos.mockClear()
}

export function gravarPorOutraJanela(...itens: Item[]) {
  naVersao(itens)
}

export function pesquisado(id: string) {
  const ofertas = servidor.precos[id] ?? []
  naVersao(servidor.lista.itens.map((atual) => (atual.id === id ? { ...atual, pesquisadoEm: "2027-01-06T15:00:00.000Z", ofertas } : atual)))
}

function gravar({ versao, itens }: Gravacao): Resposta {
  if (versao !== servidor.lista.versao) return { status: 409, corpo: { erro: "Esta lista mudou em outra janela.", motivo: "lista_alterada" } }
  naVersao(
    itens.map(({ retiradas = [], ...informado }) => {
      const atual = servidor.lista.itens.find(({ id }) => id === informado.id)
      if (!atual || produto(atual) !== produto(informado)) return { ...informado, pesquisadoEm: null, ofertas: [] }
      const ofertas = atual.ofertas.filter(({ link }) => !retiradas.includes(link))
      return { ...informado, ofertas, pesquisadoEm: retiradas.length > 0 && ofertas.length === 0 ? null : atual.pesquisadoEm }
    }),
  )
  return { status: 200, corpo: servidor.lista }
}

function normal(metodo: string, url: string, corpo: unknown): Resposta {
  if (url === "/api/assistente") {
    if (metodo !== "GET") servidor.assistente = { ...servidor.assistente, consentido: metodo === "POST" }
    return { status: 200, corpo: servidor.assistente }
  }
  if (!servidor.acesso) return { status: 403, corpo: { erro: "Sua conta não tem acesso a esta startup." } }
  if (url === BASE) return metodo === "PUT" ? gravar(corpo as Gravacao) : { status: 200, corpo: servidor.lista }
  if (url === `${BASE}/envios`) {
    naVersao(servidor.lista.itens)
    servidor.lista = { ...servidor.lista, enviadaEm: "2027-01-06T15:00:00.000Z" }
    return { status: 201, corpo: servidor.lista }
  }
  if (url.startsWith(`${BASE}/historico`)) return { status: 200, corpo: servidor.historicos[url.split("?")[1] ?? ""] }
  const [, id] = /\/itens\/(\w+)\/precos$/.exec(url) ?? []
  if (!id) throw new Error(`Pedido inesperado: ${metodo} ${url}`)
  pesquisado(id)
  return { status: 200, corpo: servidor.lista }
}

export const pedidos = vi.fn(async (url: string, init: RequestInit = {}) => {
  const metodo = init.method ?? "GET"
  const especial = servidor.proximas[`${metodo} ${url}`]?.shift()
  const { status, corpo = {}, retryAfter } = await (especial ? especial(init) : normal(metodo, url, JSON.parse((init.body as string) ?? "null")))
  // Uma cópia, como a que viaja pela rede.
  return { ok: status < 400, status, headers: new Headers(retryAfter ? { "retry-after": retryAfter } : {}), json: async () => structuredClone(corpo) }
})

export const depois = (rota: string, ...respostas: Atender[]) => (servidor.proximas[rota] = respostas)

/** O que foi enviado em cada pedido da rota. */
export const enviados = (rota: string) =>
  pedidos.mock.calls
    .filter(([url, init]) => `${init?.method ?? "GET"} ${url}` === rota)
    .map(([, init]) => ({ corpo: JSON.parse((init?.body as string) ?? "null"), chave: (init?.headers as Record<string, string> | undefined)?.["idempotency-key"] }))
