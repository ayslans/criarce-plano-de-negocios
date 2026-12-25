"use client"

import { useFormContext, type FieldValues } from "react-hook-form"
import { estiloMarcaLeitura } from "@/components/shared/CampoFormulario"
import { useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { CANAIS } from "@/features/estrategico/campos-marketing"
import { cn } from "@/lib/utils"

export function CanaisDistribuicao() {
  const { register } = useFormContext<FieldValues>()
  return (
    <fieldset disabled={useSomenteLeitura()} className="flex flex-col gap-2">
      <legend className="text-sm font-medium text-texto">Canais de distribuição</legend>
      <p className="text-sm text-texto-suave">Marque por onde o produto ou serviço chegará ao cliente.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {CANAIS.map((canal) => (
          <label key={canal.valor} className="flex items-center gap-2 text-sm text-texto">
            <input type="checkbox" value={canal.valor} {...register("distribuicao.canais")} className={cn("size-4 accent-acao", estiloMarcaLeitura)} />
            {canal.rotulo}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
