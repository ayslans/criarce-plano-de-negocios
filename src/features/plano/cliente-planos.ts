import { businessPlanSchema, planoPadrao } from "@/features/plano/schema"
import { resumoDoPlano, schemasSalvaveis, type ResumoPlano, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import type { BusinessPlan } from "@/types/business-plan"

/** Acesso aos planos pelo cliente: API do servidor ou, na demonstração estática, o navegador. */
export interface ClientePlanos {
  listar(): Promise<ResumoPlano[]>
  obter(id: string): Promise<BusinessPlan>
  criar(nome: string): Promise<BusinessPlan>
  salvarSecao(id: string, secao: SecaoSalvavel, dados: unknown, keepalive?: boolean): Promise<BusinessPlan>
}

export class SessaoExpiradaError extends Error {}

/** Navegação de página inteira: descarta o cache do Query e a store, para a próxima pessoa não ver os planos desta conta. */
export function irParaEntrada() {
  // O botão voltar não pode restaurar da memória (bfcache) a tela da conta anterior.
  window.addEventListener("pageshow", (evento) => {
    if (evento.persisted) window.location.reload()
  })
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/entrar")
}

/** O padrão do Query (3 repetições), menos quando a sessão acabou. */
export const repetirConsulta = (falhas: number, erro: Error) => !(erro instanceof SessaoExpiradaError) && falhas < 3

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const resposta = await fetch(url, init)
  if (resposta.status === 401) throw new SessaoExpiradaError("Sessão expirada")
  if (!resposta.ok) throw new Error(`Falha ${resposta.status} em ${url}`)
  return resposta.json() as Promise<T>
}

const json = { "content-type": "application/json" }

export const clienteHttp: ClientePlanos = {
  listar: () => pedir("/api/plans"),
  obter: (id) => pedir(`/api/plans/${id}`),
  criar: (nome) => pedir("/api/plans", { method: "POST", headers: json, body: JSON.stringify({ nome }) }),
  salvarSecao: (id, secao, dados, keepalive = false) =>
    pedir(`/api/plans/${id}/sections/${secao}`, { method: "PATCH", headers: json, body: JSON.stringify(dados), keepalive }),
}

/**
 * Ids fixos da demonstração: a exportação estática só gera páginas para ids conhecidos no build.
 * Cada navegador guarda até este número de planos.
 */
export const IDS_DEMO = Array.from({ length: 12 }, (_, i) => `demo-${i + 1}`)

const PREFIXO = "criarce:plano:"

export function criarClienteLocal(armazenamento: Storage): ClientePlanos {
  const ler = (id: string): BusinessPlan | null => {
    const bruto = armazenamento.getItem(PREFIXO + id)
    if (!bruto) return null
    const lido = businessPlanSchema.safeParse(JSON.parse(bruto))
    return lido.success ? lido.data : null
  }
  const gravar = (plano: BusinessPlan) => armazenamento.setItem(PREFIXO + plano.id, JSON.stringify(plano))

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
  modoDemo && typeof window !== "undefined" ? criarClienteLocal(window.localStorage) : clienteHttp
