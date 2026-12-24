import { businessPlanSchema, planoPadrao } from "@/features/plano/schema"
import { resumoDoPlano, schemasSalvaveis, type ResumoPlano, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import { fetchApi, SessaoExpiradaError } from "@/lib/api"
import { armazenamentoLocal } from "@/lib/armazenamento"
import { travaPlano } from "@/stores/trava-plano"
import type { BusinessPlan } from "@/types/business-plan"

/** Acesso aos planos pelo cliente: API do servidor ou, na demonstração estática, o navegador. */
export interface ClientePlanos {
  listar(): Promise<ResumoPlano[]>
  obter(id: string): Promise<BusinessPlan>
  criar(nome: string): Promise<BusinessPlan>
  salvarSecao(id: string, secao: SecaoSalvavel, dados: unknown, keepalive?: boolean): Promise<BusinessPlan>
}

/** Navegação de página inteira: descarta o cache do Query e a store, para a próxima pessoa não ver os planos desta conta. */
export function irParaEntrada() {
  // O botão voltar não pode restaurar da memória (bfcache) a tela da conta anterior.
  window.addEventListener("pageshow", (evento) => {
    if (evento.persisted) window.location.reload()
  })
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/entrar")
}

/** Depois do login, também de página inteira: o Next pode ter guardado o redirecionamento do proxy para a entrada. */
export function irParaJornada() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/jornada")
}

/** O padrão do Query (3 repetições), menos quando a sessão acabou. */
export const repetirConsulta = (falhas: number, erro: Error) => !(erro instanceof SessaoExpiradaError) && falhas < 3

export async function lerResposta<T>(url: string, resposta: Response): Promise<T> {
  // 202 é gravação pendente: o corpo é um aviso, não o plano.
  if (!resposta.ok || resposta.status === 202) throw new Error(`Falha ${resposta.status} em ${url}`)
  return resposta.json() as Promise<T>
}

const pedir = async <T>(url: string) => lerResposta<T>(url, await fetchApi(url))

/** Gravação sem confirmação, por método e URL: reenviar o mesmo corpo repete a chave, e o servidor não duplica. */
const semConfirmacao = new Map<string, { corpo: string; chave: string; emVoo: number }>()

/** Chave da última gravação de cada seção. O servidor grava na ordem de chegada: a antiga não pode sair depois da nova. */
const maisRecente = new Map<string, string>()

/** Outra gravação mais nova da mesma seção já foi pedida; o resultado que vale é o dela. */
export class GravacaoSuperadaError extends Error {}

// randomUUID não existe em página HTTP fora de localhost.
const novaChave = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")

// Recusa definitiva. O 409 com Retry-After ainda está em andamento e pode se concluir.
const recusada = ({ status, headers }: Response) => status === 400 || status === 404 || (status === 409 && !headers.has("retry-after"))

async function gravar<T>(method: "POST" | "PATCH", url: string, dados: unknown, keepalive?: boolean): Promise<T> {
  const alvo = `${method} ${url}`
  const corpo = JSON.stringify(dados)
  const anterior = semConfirmacao.get(alvo)
  const { chave, emVoo } = anterior?.corpo === corpo ? anterior : { chave: novaChave(), emVoo: 0 }
  // Objeto novo a cada envio: `listar` reconhece por ele se houve reenvio.
  semConfirmacao.set(alvo, { corpo, chave, emVoo: emVoo + 1 })
  // Criações são pedidos independentes: uma não supera a outra.
  if (method === "PATCH") maisRecente.set(alvo, chave)
  const conferir = () => {
    if (method === "PATCH" && maisRecente.get(alvo) !== chave) throw new GravacaoSuperadaError("Gravação superada")
  }
  // Um corpo mais novo pode ter ocupado a entrada durante o envio.
  const entrada = () => {
    const atual = semConfirmacao.get(alvo)
    return atual?.chave === chave ? atual : undefined
  }
  const descartar = () => entrada() && semConfirmacao.delete(alvo)

  try {
    const headers = { "content-type": "application/json", "idempotency-key": chave }
    const resposta = await fetchApi(url, { method, headers, body: corpo, keepalive }, conferir)
    if (recusada(resposta)) descartar()
    const salvo = await lerResposta<T>(url, resposta)
    descartar()
    return salvo
  } catch (erro) {
    // A falha de uma gravação superada, qualquer que seja, não diz nada sobre o texto atual.
    conferir()
    throw erro
  } finally {
    const atual = entrada()
    if (atual) atual.emVoo--
  }
}

/**
 * Criação sem resposta pode ter dado certo. Com a lista recarregada depois da falha, a pessoa já vê o plano,
 * e o próximo clique é um pedido novo. Lista pedida antes da falha, ou reenvio durante ela, mantém a chave.
 */
async function listar(): Promise<ResumoPlano[]> {
  const alvo = "POST /api/plans"
  const pendente = semConfirmacao.get(alvo)
  const falhouAntes = pendente?.emVoo === 0
  const lista = await pedir<ResumoPlano[]>("/api/plans")
  if (falhouAntes && semConfirmacao.get(alvo) === pendente) semConfirmacao.delete(alvo)
  return lista
}

export const clienteHttp: ClientePlanos = {
  listar,
  obter: (id) => pedir(`/api/plans/${id}`),
  criar: (nome) => gravar("POST", "/api/plans", { nome }),
  salvarSecao: (id, secao, dados, keepalive = false) => gravar("PATCH", `/api/plans/${id}/sections/${secao}`, dados, keepalive),
}

/**
 * Ids fixos da demonstração: a exportação estática só gera páginas para ids conhecidos no build.
 * Cada navegador guarda até este número de planos.
 */
export const IDS_DEMO = Array.from({ length: 12 }, (_, i) => `demo-${i + 1}`)

export const PREFIXO_PLANO = "criarce:plano:"

export function lerPlanoLocal(armazenamento: Pick<Storage, "getItem">, id: string): BusinessPlan | null {
  const bruto = armazenamento.getItem(PREFIXO_PLANO + id)
  if (!bruto) return null
  const lido = businessPlanSchema.safeParse(JSON.parse(bruto))
  return lido.success ? lido.data : null
}

export function criarClienteLocal(armazenamento: Pick<Storage, "getItem" | "setItem">): ClientePlanos {
  const ler = (id: string) => lerPlanoLocal(armazenamento, id)
  const gravar = (plano: BusinessPlan) => armazenamento.setItem(PREFIXO_PLANO + plano.id, JSON.stringify(plano))

  return {
    async listar() {
      return IDS_DEMO.map(ler)
        .filter((p): p is BusinessPlan => p !== null)
        .map(resumoDoPlano)
        .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
    },
    async obter(id) {
      const plano = ler(id)
      if (!plano) throw new Error(`Plano não encontrado: ${id}`)
      return plano
    },
    async criar(nome) {
      const livre = IDS_DEMO.find((id) => ler(id) === null)
      if (!livre) throw new Error(`A demonstração guarda até ${IDS_DEMO.length} planos por navegador.`)
      const plano = { ...planoPadrao(nome), id: livre }
      gravar(plano)
      return plano
    },
    async salvarSecao(id, secao, dados) {
      if (travaPlano.travado(id)) throw new Error("O documento está fechado para edição.")
      const plano = ler(id)
      if (!plano) throw new Error(`Plano não encontrado: ${id}`)
      const valor = schemasSalvaveis[secao].parse(dados)
      const atualizado = { ...plano, [secao]: valor, atualizadoEm: new Date().toISOString() } as BusinessPlan
      gravar(atualizado)
      return atualizado
    },
  }
}

export const modoDemo = process.env.NEXT_PUBLIC_MODO_DEMO === "1"

/** No servidor (prerender) não há localStorage; a demonstração só lê planos no navegador. */
export const clientePlanos: ClientePlanos =
  modoDemo && typeof window !== "undefined" ? criarClienteLocal(armazenamentoLocal()) : clienteHttp
