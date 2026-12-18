import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { businessPlanSchema, planoPadrao, secaoSchemas, type SecaoPlano } from "@/features/plano/schema"
import type { BusinessPlan } from "@/types/business-plan"

/** Chaves aceitas em `salvarSecao`: as seções do plano mais `avaliacoes`, que vive na raiz. */
export type SecaoSalvavel = SecaoPlano | "avaliacoes"

export const schemasSalvaveis = { ...secaoSchemas, avaliacoes: businessPlanSchema.shape.avaliacoes }

export const secaoSalvavel = (chave: string): chave is SecaoSalvavel => Object.hasOwn(schemasSalvaveis, chave)

export type ResumoPlano = { id: string; nome: string; atualizadoEm: string }

export interface PlanRepository {
  listar(): Promise<ResumoPlano[]>
  obter(id: string): Promise<BusinessPlan | null>
  criar(nome: string): Promise<BusinessPlan>
  salvarSecao(id: string, secao: SecaoSalvavel, dados: unknown): Promise<BusinessPlan>
}

export class PlanoNaoEncontradoError extends Error {
  constructor(id: string) {
    super(`Plano não encontrado: ${id}`)
  }
}

/** Só letras, números, hífen e sublinhado: impede path traversal. */
export const idValido = (id: string) => /^[a-zA-Z0-9_-]+$/.test(id)

export function criarRepositorioArquivo(dir = "data/plans"): PlanRepository {
  const caminho = (id: string) => join(dir, `${id}.json`)
  const filas = new Map<string, Promise<unknown>>()

  // Serializa gravações do mesmo plano para que leitura e escrita não se intercalem.
  const emFila = <T>(id: string, tarefa: () => Promise<T>): Promise<T> => {
    const proxima = (filas.get(id) ?? Promise.resolve()).then(tarefa, tarefa)
    filas.set(id, proxima.catch(() => undefined))
    return proxima
  }

  const ler = async (id: string): Promise<BusinessPlan | null> => {
    if (!idValido(id)) return null
    try {
      return businessPlanSchema.parse(JSON.parse(await readFile(caminho(id), "utf8")))
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === "ENOENT") return null
      throw erro
    }
  }

  const gravar = async (plano: BusinessPlan) => {
    await mkdir(dir, { recursive: true })
    const temporario = `${caminho(plano.id)}.${crypto.randomUUID()}.tmp`
    await writeFile(temporario, JSON.stringify(plano, null, 2), "utf8")
    await rename(temporario, caminho(plano.id))
  }

  return {
    async listar() {
      const arquivos = await readdir(/*turbopackIgnore: true*/ dir).catch(() => [] as string[])
      const planos = await Promise.all(
        arquivos.filter((a) => a.endsWith(".json")).map((a) => ler(a.slice(0, -5)).catch(() => null)),
      )
      return planos
        .filter((p): p is BusinessPlan => p !== null)
        .map(({ id, nome, atualizadoEm }) => ({ id, nome, atualizadoEm }))
        .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
    },

    obter: ler,

    async criar(nome) {
      const plano = planoPadrao(nome)
      await gravar(plano)
      return plano
    },

    salvarSecao: (id, secao, dados) =>
      emFila(id, async () => {
        const atual = await ler(id)
        if (!atual) throw new PlanoNaoEncontradoError(id)
        const valor = schemasSalvaveis[secao].parse(dados)
        const atualizado = businessPlanSchema.parse({ ...atual, [secao]: valor, atualizadoEm: new Date().toISOString() })
        await gravar(atualizado)
        return atualizado
      }),
  }
}

// Uma instância por diretório: a fila de escrita precisa ser compartilhada entre requisições.
const instancias = new Map<string, PlanRepository>()

export function repositorioPadrao(): PlanRepository {
  const dir = process.env.PLANS_DIR ?? "data/plans"
  const existente = instancias.get(dir)
  if (existente) return existente
  const novo = criarRepositorioArquivo(dir)
  instancias.set(dir, novo)
  return novo
}
