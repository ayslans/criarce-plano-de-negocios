import type { z } from "zod"
import type { businessPlanSchema } from "@/features/plano/schema"

export type BusinessPlan = z.infer<typeof businessPlanSchema>
export type Financeiro = BusinessPlan["financeiro"]
export type Mercado = BusinessPlan["mercado"]
export type Fofa = BusinessPlan["fofa"]
export type Marketing = BusinessPlan["marketing"]
export type Operacional = BusinessPlan["operacional"]
export type RegimeTributario = Financeiro["regimeTributario"]
export type Avaliacao = BusinessPlan["avaliacoes"][string]
