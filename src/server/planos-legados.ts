import { eq } from "drizzle-orm"
import { businessPlanSchema, secaoSchemas, type SecaoPlano } from "@/features/plano/schema"
import type { Db } from "@/server/db/cliente"
import { planoAvaliacoes, planos, planoSecoes } from "@/server/db/schema"
import type { BusinessPlan } from "@/types/business-plan"

const SECOES = Object.keys(secaoSchemas) as SecaoPlano[]

// Linhas das três tabelas para um plano completo, com os horários do próprio plano.
export function linhasDoPlano(plano: BusinessPlan) {
  const criadoEm = new Date(plano.criadoEm)
  const atualizadoEm = new Date(plano.atualizadoEm)
  const planoId = plano.id
  return {
    plano: { id: planoId, nome: plano.nome, empresa: plano.capa.empresa, criadoEm, atualizadoEm },
    secoes: SECOES.map((secao) => ({ planoId, secao, dados: plano[secao], atualizadoEm })),
    avaliacoes: Object.entries(plano.avaliacoes).map(([bloco, nota]) => ({ planoId, bloco, nota, atualizadoEm })),
  }
}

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
