import { planoPadrao } from "@/features/plano/schema"
import type { BusinessPlan } from "@/types/business-plan"
import type { Fixture } from "./celulas"
import { financeiroDeCelulas } from "./financeiro-de-celulas"

/** Plano vazio com o `financeiro` montado a partir das ENTRADAS da fixture. */
export const planoDeCelulas = (fixture: Fixture): BusinessPlan => ({ ...planoPadrao("x"), financeiro: financeiroDeCelulas(fixture) })
