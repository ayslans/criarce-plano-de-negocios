import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { businessPlanSchema, planoPadrao } from "@/features/plano/schema"
import { idValido, resumoDoPlano, schemasSalvaveis, type ResumoPlano, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import type { Acesso } from "@/server/auth/sessoes"
import { criarDb } from "@/server/db/cliente"
import { criarRepositorioSql } from "@/server/plan-repository-sql"
import type { BusinessPlan } from "@/types/business-plan"

export { idValido, schemasSalvaveis, secaoSalvavel, type ResumoPlano, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"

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

export class BancoIndisponivelError extends Error {
  constructor(causa: unknown) {
    super("Banco de dados indisponível", { cause: causa })
  }
}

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
        .map(resumoDoPlano)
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

// Falhas de conexão (rede, timeout, credenciais, banco inexistente ou em partida) do postgres.js e do Node.
const CODIGOS_CONEXAO = new Set([
  "ECONNREFUSED", "ENOTFOUND", "ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH",
  "CONNECT_TIMEOUT", "CONNECTION_CLOSED", "CONNECTION_DESTROYED", "CONNECTION_ENDED",
  "28000", "28P01", "3D000", "57P01", "57P02", "57P03", "53300",
])

// SQLSTATE classe 08: connection exceptions (08000, 08003, 08006, ...).
const codigoDeConexao = (code: string) => CODIGOS_CONEXAO.has(code) || code.startsWith("08")

// Percorre `cause` e `errors` (AggregateError, DrizzleQueryError) procurando um código de conexão.
export function falhaDeConexao(erro: unknown, profundidade = 0): boolean {
  if (!(erro instanceof Error) || profundidade > 5) return false
  const { code, cause, errors } = erro as Error & { code?: unknown; errors?: unknown[] }
  if (typeof code === "string" && codigoDeConexao(code)) return true
  return falhaDeConexao(cause, profundidade + 1) || (errors ?? []).some((e) => falhaDeConexao(e, profundidade + 1))
}

// Traduz falhas de conexão em BancoIndisponivelError; qualquer outro erro passa intacto.
export async function traduzirConexao<T>(tarefa: Promise<T>): Promise<T> {
  try {
    return await tarefa
  } catch (erro) {
    throw falhaDeConexao(erro) ? new BancoIndisponivelError(erro) : erro
  }
}

function protegerConexao(repo: PlanRepository): PlanRepository {
  return {
    listar: () => traduzirConexao(repo.listar()),
    obter: (id) => traduzirConexao(repo.obter(id)),
    criar: (nome) => traduzirConexao(repo.criar(nome)),
    salvarSecao: (id, secao, dados) => traduzirConexao(repo.salvarSecao(id, secao, dados)),
  }
}

// O repositório em arquivo é um por diretório, para a fila de gravação ser compartilhada entre requisições.
const porDiretorio = new Map<string, PlanRepository>()

// O SQL nasce a cada requisição, preso ao acesso de quem pede; a conexão é compartilhada por `criarDb`.
export function repositorioPadrao(acesso: Acesso | null): PlanRepository {
  const url = process.env.DATABASE_URL
  if (url) return protegerConexao(criarRepositorioSql(criarDb(url), acesso))
  const dir = process.env.PLANS_DIR ?? "data/plans"
  const repo = porDiretorio.get(dir) ?? criarRepositorioArquivo(dir)
  porDiretorio.set(dir, repo)
  return repo
}
