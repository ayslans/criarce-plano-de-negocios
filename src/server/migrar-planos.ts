import { readdir } from "node:fs/promises"
import { eq } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { planoAvaliacoes, planos, planoSecoes } from "@/server/db/schema"
import type { PlanRepository } from "@/server/plan-repository"
import { linhasDoPlano } from "@/server/plan-repository-sql"

export type ResultadoMigracao = {
  inseridos: number
  atualizados: number
  ignorados: number
  falhas: { id: string; erro: string }[]
}

// Ids de todos os planos .json do diretório, inclusive os corrompidos (que `listar` esconderia).
// Diretório ausente ou ilegível lança: contagem zero não pode passar por migração bem-sucedida.
export async function idsDoDiretorio(dir: string): Promise<string[]> {
  const arquivos = await readdir(dir).catch((erro: unknown) => {
    throw new Error(`Diretório de planos não encontrado ou ilegível: ${dir}`, { cause: erro })
  })
  return arquivos.filter((a) => a.endsWith(".json")).map((a) => a.slice(0, -5))
}

// Idempotente: insere o que falta, atualiza só se a origem for mais nova (comparando instantes), ignora o resto.
// Cada plano roda em transação própria, com a linha bloqueada; falha em um plano não interrompe os demais.
export async function migrarPlanos(origem: PlanRepository, db: Db, ids: string[]): Promise<ResultadoMigracao> {
  const resultado: ResultadoMigracao = { inseridos: 0, atualizados: 0, ignorados: 0, falhas: [] }
  for (const id of ids) {
    try {
      const plano = await origem.obter(id)
      if (!plano) throw new Error("plano não encontrado na origem")
      const linhas = linhasDoPlano(plano)
      const situacao = await db.transaction(async (tx) => {
        const [existente] = await tx.select({ atualizadoEm: planos.atualizadoEm }).from(planos).where(eq(planos.id, id)).for("update")
        if (existente && linhas.plano.atualizadoEm <= existente.atualizadoEm) return "ignorados" as const
        await tx.insert(planos).values(linhas.plano).onConflictDoUpdate({ target: planos.id, set: linhas.plano })
        await tx.delete(planoSecoes).where(eq(planoSecoes.planoId, id))
        await tx.delete(planoAvaliacoes).where(eq(planoAvaliacoes.planoId, id))
        await tx.insert(planoSecoes).values(linhas.secoes)
        if (linhas.avaliacoes.length > 0) await tx.insert(planoAvaliacoes).values(linhas.avaliacoes)
        return existente ? ("atualizados" as const) : ("inseridos" as const)
      })
      resultado[situacao]++
    } catch (erro) {
      resultado.falhas.push({ id, erro: erro instanceof Error ? erro.message : String(erro) })
    }
  }
  return resultado
}
