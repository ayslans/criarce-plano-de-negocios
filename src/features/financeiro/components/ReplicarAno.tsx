"use client"

import { useState } from "react"
import { useFormContext } from "react-hook-form"
import { PercentInput } from "@/components/shared/PercentInput"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { Button } from "@/components/ui/button"
import type { Financeiro } from "@/types/business-plan"

const arredondar = (v: number) => Math.round(v * 1e10) / 1e10

/**
 * Copia estágio e índice do Ano 1 para os anos 2 a 5 e soma o reajuste à variação do custo fixo de cada ano.
 * Cada clique soma de novo; o reajuste é um acréscimo, não um valor absoluto.
 */
export function ReplicarAno() {
  const { getValues, setValue } = useFormContext<{ sazonalidade: Financeiro["sazonalidade"] }>()
  const salvarRascunho = useSalvarRascunho()
  const leitura = useSomenteLeitura()
  const [reajuste, setReajuste] = useState(0)

  const replicar = () => {
    const [primeiro, ...demais] = getValues("sazonalidade.anos")
    const anos = [primeiro, ...demais.map((ano) => ({
      ...ano,
      estagio: [...primeiro.estagio],
      indice: [...primeiro.indice],
      variacaoCustoFixo: arredondar(ano.variacaoCustoFixo + reajuste),
    }))]
    setValue("sazonalidade.anos", anos, { shouldDirty: true })
    salvarRascunho()
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex w-56 flex-col gap-1.5">
        <label htmlFor="reajuste-sazonalidade" className="text-sm font-medium text-texto">
          Reajuste do custo fixo
        </label>
        <PercentInput id="reajuste-sazonalidade" value={reajuste} onChange={setReajuste} />
      </div>
      <Button type="button" variant="outline" disabled={leitura} onClick={replicar}>
        Replicar Ano 1 com reajuste de {arredondar(reajuste * 100)}%
      </Button>
    </div>
  )
}
