import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { businessPlanSchema, planoPadrao } from "@/features/plano/schema"
import { idValido, resumoDoPlano, schemasSalvaveis, type ResumoPlano, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import type { Acesso } from "@/server/auth/sessoes"
import { criarDb } from "@/server/db/cliente"
import { criarRepositorioSql } from "@/server/plan-repository-sql"
import { derivarChaves, dirChaves, lerMestra, type Chaves } from "@/server/seguranca/chaves"
import { ChaveMestraError } from "@/server/seguranca/conta"
import type { BusinessPlan } from "@/types/business-plan"

export { idValido, schemasSalvaveis, secaoSalvavel, type ResumoPlano, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"

export interface PlanRepository {
  listar(): Promise<ResumoPlano[]>
  obter(id: string): Promise<BusinessPlan | null>
  criar(nome: string, chave?: string): Promise<BusinessPlan>
  salvarSecao(id: string, secao: SecaoSalvavel, dados: unknown, chave?: string): Promise<BusinessPlan>
  /** Registra na auditoria um pedido recusado antes de chegar ao repositório. */
  recusar(acao: string, motivo: string, chave?: string): Promise<void>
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

export class IdempotenciaError extends Error {
  constructor(readonly status: 202 | 409, mensagem: string, readonly esperarS?: number) {
    super(mensagem)
  }
}

/** Sempre depois da anterior, mesmo com o plano adiante do relógio: importação e vínculo comparam estas datas. */
export const proximaAtualizacao = (anterior: string) =>
  new Date(Math.max(Date.now(), (Date.parse(anterior) || 0) + 1)).toISOString()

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
        const atualizado = businessPlanSchema.parse({ ...atual, [secao]: valor, atualizadoEm: proximaAtualizacao(atual.atualizadoEm) })
        await gravar(atualizado)
        return atualizado
      }),

    // O arquivo não tem auditoria.
    recusar: async () => {},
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
    criar: (nome, chave) => traduzirConexao(repo.criar(nome, chave)),
    salvarSecao: (id, secao, dados, chave) => traduzirConexao(repo.salvarSecao(id, secao, dados, chave)),
    recusar: (acao, motivo, chave) => traduzirConexao(repo.recusar(acao, motivo, chave)),
  }
}

// O repositório em arquivo é um por diretório, para a fila de gravação ser compartilhada entre requisições.
const porDiretorio = new Map<string, PlanRepository>()

function lerMestraDoApp(): Buffer | null {
  try {
    return lerMestra(dirChaves())
  } catch (erro) {
    throw new ChaveMestraError(erro)
  }
}

let chavesDoProcesso: Chaves | undefined

// Lê o arquivo uma vez por processo. A ausência não fica memorizada: depois do `db:migrar`, a próxima chamada já funciona.
export function chavesDoApp(): Chaves {
  if (chavesDoProcesso) return chavesDoProcesso
  const mestra = lerMestraDoApp()
  if (!mestra) throw new ChaveMestraError()
  return (chavesDoProcesso = derivarChaves(mestra))
}

// O SQL nasce a cada requisição, preso ao acesso de quem pede; a conexão é compartilhada por `criarDb`.
export function repositorioPadrao(acesso: Acesso | null): PlanRepository {
  const url = process.env.DATABASE_URL
  if (url) return protegerConexao(criarRepositorioSql(criarDb(url), chavesDoApp(), acesso))
  const dir = process.env.PLANS_DIR ?? "data/plans"
  const repo = porDiretorio.get(dir) ?? criarRepositorioArquivo(dir)
  porDiretorio.set(dir, repo)
  return repo
}
