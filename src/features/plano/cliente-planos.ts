import { businessPlanSchema, planoPadrao } from "@/features/plano/schema"
import { resumoDoPlano, schemasSalvaveis, type ResumoPlano, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import { fetchApi, RecusaError, SessaoExpiradaError } from "@/lib/api"
import { armazenamentoLocal } from "@/lib/armazenamento"
import { travaPlano } from "@/stores/trava-plano"
import type { BusinessPlan } from "@/types/business-plan"

/** `versao` vem de `Plano-Versao`, como "documento.número". Ausente no protótipo, que não tem servidor. */
export type PlanoAberto = BusinessPlan & { versao?: string }

/** `base`: a versão em que o texto da seção se baseou. */
type OpcoesGravacao = { keepalive?: boolean; base?: string }

/** Acesso aos planos pelo cliente: API do servidor ou, na demonstração estática, o navegador. */
export interface ClientePlanos {
  listar(): Promise<ResumoPlano[]>
  /** `porSalvar`: seções que esta leitura não vai refazer na tela. As chaves pendentes delas continuam a valer. */
  obter(id: string, porSalvar?: SecaoSalvavel[]): Promise<PlanoAberto>
  criar(nome: string): Promise<BusinessPlan>
  salvarSecao(id: string, secao: SecaoSalvavel, dados: unknown, opcoes?: OpcoesGravacao): Promise<PlanoAberto>
}

export const ATRASO_AUTOSAVE_MS = 800

const MOTIVOS = ["secao_alterada", "outro_documento", "fora_da_equipe", "documento_em_avaliacao", "documento_aceito"] as const

/** O servidor recusou a seção sem gravar nada: o texto se baseou em uma versão que não vale mais. */
export class ConflitoError extends Error {
  constructor(readonly motivo: (typeof MOTIVOS)[number]) {
    super("Gravação recusada")
  }
}

/** O documento está com o mentor ou já foi aceito: nenhuma seção é gravada até a edição voltar. */
export const motivoDaPausa = (motivo?: ConflitoError["motivo"]) => motivo === "documento_em_avaliacao" || motivo === "documento_aceito"

export class PlanoNaoEncontradoError extends Error {}

/** A ação parou porque há texto que só existe nesta aba, em `href`. */
export class TextoNaoSalvoError extends RecusaError {
  constructor(
    mensagem: string,
    readonly href: string,
    readonly em: "plano" | "documento",
  ) {
    super(mensagem)
  }
}

export const documentoDaVersao = (versao?: string) => versao?.split(".")[0]

/** Do mesmo documento, e mais nova que a outra. */
export const versaoPosterior = (versao: string, outra?: string) =>
  documentoDaVersao(versao) === documentoDaVersao(outra) && Number(versao.split(".")[1]) > Number(outra?.split(".")[1])

/**
 * Navegação de página inteira: descarta o cache do Query e a store, para que nada da conta anterior apareça ou seja gravado na próxima.
 * Não termina: quem espera por ela continua inativo até a página sair.
 */
export function trocarDePagina(destino: string): Promise<never> {
  // O botão voltar não pode restaurar da memória (bfcache) a tela da conta anterior.
  window.addEventListener("pageshow", (evento) => {
    if (evento.persisted) window.location.reload()
  })
  window.location.assign(destino)
  return new Promise(() => {})
}

export const irParaEntrada = () => void trocarDePagina("/entrar")

/** O padrão do Query (3 repetições), menos quando a sessão acabou. */
export const repetirConsulta = (falhas: number, erro: Error) => !(erro instanceof SessaoExpiradaError) && falhas < 3

export async function lerResposta<T>(url: string, resposta: Response): Promise<T> {
  // 202 é gravação pendente: o corpo é um aviso, não o plano.
  if (!resposta.ok || resposta.status === 202) throw new Error(`Falha ${resposta.status} em ${url}`)
  return resposta.json() as Promise<T>
}

async function lerPlano(url: string, resposta: Response): Promise<PlanoAberto> {
  if (resposta.status === 404) throw new PlanoNaoEncontradoError(`Falha 404 em ${url}`)
  const plano = await lerResposta<BusinessPlan>(url, resposta)
  const versao = resposta.headers.get("plano-versao")
  return versao ? { ...plano, versao } : plano
}

/** Gravação sem confirmação, por método e URL: reenviar o mesmo corpo repete a chave, e o servidor não duplica. */
const semConfirmacao = new Map<string, { corpo: string; chave: string; emVoo: number }>()

/** Chaves enviadas em cada seção e ainda sem confirmação: o servidor as reconhece como da própria pessoa. */
const pendentes = new Map<string, Map<string, { emVoo: number }>>()
const LIMITE_PENDENTES = 20

/** Chave da última gravação de cada seção. O servidor grava na ordem de chegada: a antiga não pode sair depois da nova. */
const maisRecente = new Map<string, string>()

/** Outra gravação mais nova da mesma seção já foi pedida; o resultado que vale é o dela. */
export class GravacaoSuperadaError extends Error {}

// randomUUID não existe em página HTTP fora de localhost.
export const novaChave = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")

// Recusa definitiva. O 409 com Retry-After ainda está em andamento e pode se concluir.
export const recusada = ({ status, headers }: Response) => status === 400 || status === 404 || (status === 409 && !headers.has("retry-after"))

/** Registra o envio entre as pendentes da seção e devolve o que fazer com a chave quando ele terminar. */
function acompanhar(alvo: string, chave: string) {
  const daSecao = pendentes.get(alvo) ?? new Map<string, { emVoo: number }>()
  const outras = [...daSecao.keys()].filter((outra) => outra !== chave).slice(-LIMITE_PENDENTES)
  pendentes.set(alvo, daSecao.set(chave, { emVoo: (daSecao.get(chave)?.emVoo ?? 0) + 1 }))

  return {
    outras,
    /** A versão confirmada já inclui os envios anteriores. Os posteriores, e os que estão em voo, continuam pendentes. */
    confirmar() {
      if (!daSecao.has(chave)) return
      for (const [outra, { emVoo }] of daSecao) {
        if (outra === chave) break
        if (emVoo === 0) daSecao.delete(outra)
      }
      daSecao.delete(chave)
    },
    recusar: () => daSecao.get(chave)?.emVoo === 1 && daSecao.delete(chave),
    encerrar() {
      const envio = daSecao.get(chave)
      if (envio) envio.emVoo--
    },
  }
}

export async function motivoDoConflito(resposta: Response) {
  const corpo = (await resposta.json().catch(() => null)) as { motivo?: string } | null
  return MOTIVOS.find((motivo) => motivo === corpo?.motivo)
}

async function gravar(method: "POST" | "PATCH", url: string, dados: unknown, { keepalive, base }: OpcoesGravacao = {}): Promise<PlanoAberto> {
  const alvo = `${method} ${url}`
  const corpo = JSON.stringify(dados)
  const anterior = semConfirmacao.get(alvo)
  const { chave, emVoo } = anterior?.corpo === corpo ? anterior : { chave: novaChave(), emVoo: 0 }
  // Objeto novo a cada envio: `chavesParadas` reconhece por ele se houve reenvio.
  semConfirmacao.set(alvo, { corpo, chave, emVoo: emVoo + 1 })
  // Criações são pedidos independentes: uma não supera a outra.
  if (method === "PATCH") maisRecente.set(alvo, chave)
  const envio = acompanhar(alvo, chave)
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
    const headers = {
      "content-type": "application/json",
      "idempotency-key": chave,
      ...(base && { "plano-base": base }),
      ...(method === "PATCH" && envio.outras.length > 0 && { "plano-pendentes": envio.outras.join(",") }),
    }
    const resposta = await fetchApi(url, { method, headers, body: corpo, keepalive }, conferir)
    if (recusada(resposta)) {
      descartar()
      envio.recusar()
      const motivo = await motivoDoConflito(resposta)
      if (motivo) throw new ConflitoError(motivo)
    }
    const salvo = await lerPlano(url, resposta)
    descartar()
    envio.confirmar()
    return salvo
  } catch (erro) {
    // A falha de uma gravação superada, qualquer que seja, não diz nada sobre o texto atual.
    conferir()
    throw erro
  } finally {
    const atual = entrada()
    if (atual) atual.emVoo--
    envio.encerrar()
  }
}

/** Fotografa as chaves sem pedido em voo. A função devolvida solta as que não foram reenviadas desde então. */
function chavesParadas(vale: (alvo: string) => boolean): () => void {
  const mapas: [string, Map<string, { emVoo: number }>][] = [["", semConfirmacao], ...pendentes]
  const paradas = mapas.flatMap(([alvo, mapa]) =>
    [...mapa].filter(([nome, { emVoo }]) => emVoo === 0 && vale(alvo || nome)).map(([nome, envio]) => ({ mapa, nome, envio })),
  )
  return () => paradas.forEach(({ mapa, nome, envio }) => mapa.get(nome) === envio && mapa.delete(nome))
}

/**
 * Criação sem resposta pode ter dado certo. Com a lista recarregada depois da falha, a pessoa já vê o plano,
 * e o próximo clique é um pedido novo. Lista pedida antes da falha, ou reenvio durante ela, mantém a chave.
 */
async function listar(): Promise<ResumoPlano[]> {
  const soltar = chavesParadas((alvo) => alvo === "POST /api/plans")
  const lista = await lerResposta<ResumoPlano[]>("/api/plans", await fetchApi("/api/plans"))
  soltar()
  return lista
}

/** O texto lido já traz as gravações sem resposta que deram certo: as chaves delas deixam de ser pendentes. */
async function obter(id: string, porSalvar: SecaoSalvavel[] = []): Promise<PlanoAberto> {
  const url = `/api/plans/${id}`
  const secoes = `PATCH ${url}/sections/`
  const mantidas = porSalvar.map((secao) => secoes + secao)
  const soltar = chavesParadas((alvo) => alvo.startsWith(secoes) && !mantidas.includes(alvo))
  const plano = await lerPlano(url, await fetchApi(url))
  soltar()
  return plano
}

export const clienteHttp: ClientePlanos = {
  listar,
  obter,
  criar: (nome) => gravar("POST", "/api/plans", { nome }),
  salvarSecao: (id, secao, dados, { keepalive = false, base } = {}) =>
    gravar("PATCH", `/api/plans/${id}/sections/${secao}`, dados, { keepalive, base }),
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
