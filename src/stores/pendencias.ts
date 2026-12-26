import type { TipoDeTexto } from "@/features/documentos/secoes"
import { nomesDocumento } from "@/features/documentos/tipos"
import { resumoDoPlano } from "@/features/plano/secoes-salvaveis"
import type { BusinessPlan } from "@/types/business-plan"
import { listaEmEdicao, listasPorSalvar, useListasStore } from "@/stores/useListasStore"
import { planoPorSalvar, planosPorSalvar, usePlanStore } from "@/stores/usePlanStore"
import { textosPorSalvar, useTextosStore } from "@/stores/useTextosStore"

/** O que só existe nesta aba, com o endereço em que se resolve. */
export type Pendencia = { nome: string; href: string; em: "plano" | "documento" }

const enderecoDoPlano = (id: string) => `/planos/${id}/capa`

export const doPlano = (plano: BusinessPlan): Pendencia => ({ nome: resumoDoPlano(plano).nome, href: enderecoDoPlano(plano.id), em: "plano" })
export const doTexto = (tipo: TipoDeTexto): Pendencia => ({ nome: nomesDocumento[tipo], href: `/documentos/${tipo}`, em: "documento" })

const enderecoDaLista = (startup: string) => `/mentor/${startup}/lista`
const daLista = (startup: string): Pendencia => ({ nome: `Lista de Compras de ${listaEmEdicao(startup)?.salva.startup}`, href: enderecoDaLista(startup), em: "documento" })

const tiposPorSalvar = () => [...new Set(textosPorSalvar().map(({ tipo }) => tipo))]

/** Sair da página perderia estes textos. */
export const lerPendencias = (): Pendencia[] => [
  ...planosPorSalvar(usePlanStore.getState()).map(({ plano }) => doPlano(plano)),
  ...tiposPorSalvar().map(doTexto),
  ...listasPorSalvar().map(daLista),
]

/** A primeira. Sem o nome, que muda a cada tecla. */
export function usePendencia(): Omit<Pendencia, "nome"> | undefined {
  const planoId = usePlanStore(planoPorSalvar)
  const tipo = useTextosStore((s) => textosPorSalvar(s)[0]?.tipo)
  const startup = useListasStore((s) => listasPorSalvar(s)[0])
  if (planoId) return { href: enderecoDoPlano(planoId), em: "plano" }
  if (tipo) return doTexto(tipo)
  return startup ? { href: enderecoDaLista(startup), em: "documento" } : undefined
}
