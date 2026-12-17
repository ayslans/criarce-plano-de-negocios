import { z } from "zod"
import type { SecaoPlano } from "@/lib/etapas"
import { capaSchema, fofaSchema, marketingSchema, operacionalSchema, parecerSchema, sumarioSchema } from "@/features/estrategico/schema"
import { financeiroSchema } from "@/features/financeiro/schema"
import { mercadoSchema } from "@/features/mercado/schema"
import type { BusinessPlan } from "@/types/business-plan"

export type { SecaoPlano }

export const AVALIACOES = ["Regular", "Bom", "Ótimo"] as const

export const businessPlanSchema = z.object({
  id: z.string().min(1),
  nome: z.string(),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
  capa: capaSchema,
  sumario: sumarioSchema,
  mercado: mercadoSchema,
  fofa: fofaSchema,
  marketing: marketingSchema,
  operacional: operacionalSchema,
  financeiro: financeiroSchema,
  parecer: parecerSchema,
  avaliacoes: z.record(z.string(), z.enum(AVALIACOES)).default({}),
})

export const secaoSchemas: Record<SecaoPlano, z.ZodTypeAny> = {
  capa: capaSchema,
  sumario: sumarioSchema,
  mercado: mercadoSchema,
  fofa: fofaSchema,
  marketing: marketingSchema,
  operacional: operacionalSchema,
  financeiro: financeiroSchema,
  parecer: parecerSchema,
}

export function planoPadrao(nome: string): BusinessPlan {
  const agora = new Date().toISOString()
  return businessPlanSchema.parse({ id: crypto.randomUUID(), nome, criadoEm: agora, atualizadoEm: agora })
}


