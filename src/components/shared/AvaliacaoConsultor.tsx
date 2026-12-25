"use client"

import { useId } from "react"
import { estiloMarcaLeitura } from "@/components/shared/CampoFormulario"
import { useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { AVALIACOES } from "@/features/plano/schema"
import { cn } from "@/lib/utils"
import { usePlanStore } from "@/stores/usePlanStore"
import type { Avaliacao } from "@/types/business-plan"

// Textos da planilha (Plan1!Q33:Q35), sem travessão.
const DESCRICOES: Record<Avaliacao, string> = {
  Regular: "Recomendado verificar",
  Bom: "De acordo, porém pode ser melhorado",
  Ótimo: "Informação completa e consistente",
}

export function AvaliacaoConsultor({ blocoId }: { blocoId: string }) {
  const nome = useId()
  const atual = usePlanStore((s) => s.plano?.avaliacoes[blocoId])
  const vendoSalvo = usePlanStore((s) => s.conflitos.avaliacoes?.meu !== undefined)
  const pausado = useSomenteLeitura()

  const avaliar = (valor: Avaliacao) => {
    const { plano, atualizarSecao } = usePlanStore.getState()
    if (plano) atualizarSecao("avaliacoes", { ...plano.avaliacoes, [blocoId]: valor })
  }

  return (
    <fieldset disabled={vendoSalvo || pausado} className="flex flex-col gap-3 rounded-[var(--raio-card)] border border-borda bg-superficie p-5">
      <legend className="px-1 font-heading text-lg font-semibold text-texto">Avaliação do consultor</legend>
      <div className="flex flex-col gap-2 sm:flex-row">
        {AVALIACOES.map((valor) => (
          <label
            key={valor}
            className={cn(
              "flex flex-1 cursor-pointer items-start gap-2 rounded-xl border border-borda px-4 py-3 text-sm text-texto",
              "transition-colors duration-150 ease-padrao motion-reduce:transition-none",
              "hover:border-destaque has-[:checked]:border-destaque has-[:checked]:bg-superficie-elevada has-[:disabled]:cursor-default has-[:disabled]:border-dashed has-[:disabled]:bg-transparent",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foco",
            )}
          >
            <input
              type="radio"
              name={nome}
              value={valor}
              checked={atual === valor}
              onChange={() => avaliar(valor)}
              className={cn("mt-0.5 accent-acao disabled:size-4 disabled:rounded-full", estiloMarcaLeitura)}
            />
            <span>
              <span className="font-semibold">{valor}</span>
              <span className="block text-texto-suave">{DESCRICOES[valor]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
