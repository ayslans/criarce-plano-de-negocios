import { eq } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { planoAvaliacoes, planos, planoSecoes } from "@/server/db/schema"
import type { PlanRepository } from "@/server/plan-repository"
import { SECOES } from "@/server/plan-repository-sql"
import type { BusinessPlan } from "@/types/business-plan"

export type ResultadoMigracao = { inseridos: number; atualizados: number; ignorados: number }

// Grava o plano inteiro preservando id e datas da origem; seções e avaliações do banco são substituídas.
async function gravarPlano(db: Db, plano: BusinessPlan) {
  const criadoEm = new Date(plano.criadoEm)
  const atualizadoEm = new Date(plano.atualizadoEm)
  const linha = { nome: plano.nome, empresa: plano.capa.empresa, criadoEm, atualizadoEm }
  await db.transaction(async (tx) => {
    await tx.insert(planos).values({ id: plano.id, ...linha }).onConflictDoUpdate({ target: planos.id, set: linha })
    await tx.delete(planoSecoes).where(eq(planoSecoes.planoId, plano.id))
    await tx.delete(planoAvaliacoes).where(eq(planoAvaliacoes.planoId, plano.id))
    await tx.insert(planoSecoes).values(SECOES.map((secao) => ({ planoId: plano.id, secao, dados: plano[secao], atualizadoEm })))
    const avaliacoes = Object.entries(plano.avaliacoes)
    if (avaliacoes.length === 0) return
    await tx.insert(planoAvaliacoes).values(avaliacoes.map(([bloco, nota]) => ({ planoId: plano.id, bloco, nota, atualizadoEm })))
  })
}

// Idempotente: insere o que falta, atualiza só se a origem for mais nova (comparando instantes), ignora o resto.
export async function migrarPlanos(origem: PlanRepository, db: Db): Promise<ResultadoMigracao> {
  const resultado: ResultadoMigracao = { inseridos: 0, atualizados: 0, ignorados: 0 }
  for (const { id } of await origem.listar()) {
    const plano = await origem.obter(id)
    if (!plano) continue
    const [existente] = await db.select({ atualizadoEm: planos.atualizadoEm }).from(planos).where(eq(planos.id, id))
    if (existente && new Date(plano.atualizadoEm) <= existente.atualizadoEm) {
      resultado.ignorados++
      continue
    }
    await gravarPlano(db, plano)
    resultado[existente ? "atualizados" : "inseridos"]++
  }
  return resultado
}
