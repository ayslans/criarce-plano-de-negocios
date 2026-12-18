import { businessPlanSchema, secaoSchemas, type SecaoPlano } from "@/features/plano/schema"
import type { BusinessPlan } from "@/types/business-plan"

/** Chaves aceitas ao salvar uma seção: as seções do plano mais `avaliacoes`, que vive na raiz. */
export type SecaoSalvavel = SecaoPlano | "avaliacoes"

export const schemasSalvaveis = { ...secaoSchemas, avaliacoes: businessPlanSchema.shape.avaliacoes }

export const secaoSalvavel = (chave: string): chave is SecaoSalvavel => Object.hasOwn(schemasSalvaveis, chave)

export type ResumoPlano = { id: string; nome: string; atualizadoEm: string }

/** Na lista, o plano aparece com o nome da empresa da capa; sem empresa, com o nome dado na criação. */
type DadosDoResumo = Pick<BusinessPlan, "id" | "nome" | "atualizadoEm"> & { capa: Pick<BusinessPlan["capa"], "empresa"> }

export const resumoDoPlano = ({ id, nome, atualizadoEm, capa }: DadosDoResumo): ResumoPlano => ({
  id,
  nome: capa.empresa.trim() || nome,
  atualizadoEm,
})

/** Só letras, números, hífen e sublinhado: impede path traversal. */
export const idValido = (id: string) => /^[a-zA-Z0-9_-]+$/.test(id)
