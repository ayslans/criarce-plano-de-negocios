import { businessPlanSchema, secaoSchemas, type SecaoPlano } from "@/features/plano/schema"

/** Chaves aceitas ao salvar uma seção: as seções do plano mais `avaliacoes`, que vive na raiz. */
export type SecaoSalvavel = SecaoPlano | "avaliacoes"

export const schemasSalvaveis = { ...secaoSchemas, avaliacoes: businessPlanSchema.shape.avaliacoes }

export const secaoSalvavel = (chave: string): chave is SecaoSalvavel => Object.hasOwn(schemasSalvaveis, chave)

export type ResumoPlano = { id: string; nome: string; atualizadoEm: string }

/** Só letras, números, hífen e sublinhado: impede path traversal. */
export const idValido = (id: string) => /^[a-zA-Z0-9_-]+$/.test(id)
