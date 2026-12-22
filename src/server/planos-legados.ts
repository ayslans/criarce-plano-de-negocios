import { eq } from "drizzle-orm"
import { businessPlanSchema } from "@/features/plano/schema"
import type { Db } from "@/server/db/cliente"
import { planoAvaliacoes, planos, planoSecoes } from "@/server/db/schema"
import type { BusinessPlan } from "@/types/business-plan"

// Sem filtro de dono: só a migração usa, nunca uma rota.
export async function lerPlanoLegado(db: Db, id: string): Promise<BusinessPlan | null> {
  const [plano] = await db.select().from(planos).where(eq(planos.id, id))
  if (!plano) return null
  const [secoes, avaliacoes] = await Promise.all([
    db.select().from(planoSecoes).where(eq(planoSecoes.planoId, id)),
    db.select().from(planoAvaliacoes).where(eq(planoAvaliacoes.planoId, id)),
  ])
  return businessPlanSchema.parse({
    id: plano.id,
    nome: plano.nome,
    criadoEm: plano.criadoEm.toISOString(),
    atualizadoEm: plano.atualizadoEm.toISOString(),
    ...Object.fromEntries(secoes.map(({ secao, dados }) => [secao, dados])),
    avaliacoes: Object.fromEntries(avaliacoes.map(({ bloco, nota }) => [bloco, nota])),
  })
}
