import { create } from "zustand"
import { ZodError } from "zod"
import { calcularPlano, type ResultadoPlano } from "@/engine"
import type { ChaveSalvavel } from "@/lib/etapas"
import { travaPlano } from "@/stores/trava-plano"
import type { BusinessPlan } from "@/types/business-plan"

export type EstadoSalvamento = "salvo" | "salvando" | "erro" | "pendente"

type PlanState = {
  plano: BusinessPlan | null
  resultado: ResultadoPlano | null
  dirty: Set<ChaveSalvavel>
  /** Rascunho da tela com valor fora do schema: nada foi gravado, então a tela exibe "Não salvo" mesmo que o autosave conclua. */
  rascunhoInvalido: boolean
  estadoSalvamento: EstadoSalvamento
  salvoEm?: Date
  hidratar: (plano: BusinessPlan) => void
  atualizarSecao: <S extends ChaveSalvavel>(secao: S, dados: BusinessPlan[S]) => void
  marcarSalvando: () => void
  marcarSalvo: (secao: ChaveSalvavel, em: Date) => void
  marcarErro: () => void
  marcarRascunhoInvalido: (invalido: boolean) => void
}

/** Edição em andamento pode estar fora do schema; nesse caso mantém o último resultado válido. */
const calcular = (plano: BusinessPlan, anterior: ResultadoPlano | null) => {
  try {
    return calcularPlano(plano)
  } catch (erro) {
    if (erro instanceof ZodError) return anterior
    throw erro
  }
}

export const usePlanStore = create<PlanState>()((set) => ({
  plano: null,
  resultado: null,
  dirty: new Set(),
  rascunhoInvalido: false,
  estadoSalvamento: "salvo",
  salvoEm: undefined,

  hidratar: (plano) =>
    set({ plano, resultado: calcular(plano, null), dirty: new Set(), rascunhoInvalido: false, estadoSalvamento: "salvo", salvoEm: undefined }),

  atualizarSecao: (secao, dados) =>
    set((s) => {
      if (!s.plano || travaPlano.travado(s.plano.id)) return s
      const plano = { ...s.plano, [secao]: dados }
      return {
        plano,
        resultado: calcular(plano, s.resultado),
        dirty: new Set(s.dirty).add(secao),
        estadoSalvamento: "pendente",
      }
    }),

  marcarSalvando: () => set({ estadoSalvamento: "salvando" }),

  marcarSalvo: (secao, em) =>
    set((s) => {
      const dirty = new Set(s.dirty)
      dirty.delete(secao)
      return { dirty, salvoEm: em, estadoSalvamento: dirty.size === 0 ? "salvo" : "pendente" }
    }),

  marcarErro: () => set({ estadoSalvamento: "erro" }),

  marcarRascunhoInvalido: (invalido) => set({ rascunhoInvalido: invalido }),
}))
