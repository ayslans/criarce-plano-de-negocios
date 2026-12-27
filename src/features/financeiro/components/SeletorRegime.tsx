"use client"

import { useFormContext } from "react-hook-form"
import { estiloLeitura } from "@/components/shared/CampoFormulario"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { regimeTributarioSchema } from "@/features/financeiro/schema"
import { usePlanStore } from "@/stores/usePlanStore"
import { cn } from "@/lib/utils"
import type { Financeiro } from "@/types/business-plan"

const REGIMES = [
  { valor: "MEI", rotulo: "MEI" },
  { valor: "SIMPLES", rotulo: "Simples Nacional" },
  { valor: "PRESUMIDO", rotulo: "Lucro Presumido" },
  { valor: "REAL", rotulo: "Lucro Real" },
] as const

/**
 * Troca o regime reaproveitando as atividades. O schema completa os campos do novo regime com os padrões
 * (ex.: ISS 5%), e o formulário recebe esse resultado para a tela mostrar o mesmo valor que será gravado.
 */
export function SeletorRegime() {
  const { getValues, setValue, register } = useFormContext<{ regimeTributario: Financeiro["regimeTributario"] }>()
  const salvarRascunho = useSalvarRascunho()
  const leitura = useSomenteLeitura()
  const trocar = (tipo: string) => {
    const novo = regimeTributarioSchema.safeParse({ ...getValues("regimeTributario"), tipo })
    usePlanStore.getState().marcarRascunhoInvalido(!novo.success)
    if (!novo.success) return
    setValue("regimeTributario", novo.data, { shouldDirty: true })
    salvarRascunho()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="regime-tipo" className="text-sm font-medium text-texto">
        Regime tributário
      </label>
      <select
        id="regime-tipo"
        {...register("regimeTributario.tipo", { onChange: (e) => trocar(e.target.value) })}
        disabled={leitura}
        className={cn("w-full rounded-md border border-borda bg-superficie-elevada px-3 py-2 text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco", estiloLeitura)}
      >
        {REGIMES.map((r) => (
          <option key={r.valor} value={r.valor}>
            {r.rotulo}
          </option>
        ))}
      </select>
    </div>
  )
}
