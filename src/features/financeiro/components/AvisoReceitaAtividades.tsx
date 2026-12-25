"use client"

import { Warning } from "@phosphor-icons/react"
import { useFormContext } from "react-hook-form"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { Button } from "@/components/ui/button"
import { formatarMoeda } from "@/lib/formatters"
import { usePlanStore } from "@/stores/usePlanStore"
import type { Financeiro } from "@/types/business-plan"

type Atividades = Financeiro["regimeTributario"]["atividades"]

const centavos = (v: number) => Math.round(v * 100) / 100
const total = (atividades: Atividades) => atividades.reduce((s, a) => s + a.receitaMensal, 0)

/**
 * Reparte `faturamento` entre as atividades na proporção da receita atual (a diferença de centavos fica na última).
 * Sem receita informada, a primeira atividade recebe tudo; sem atividades, cria uma de Comércio.
 */
export function ajustarAtividades(atividades: Atividades, faturamento: number): Atividades {
  if (atividades.length === 0) return [{ atividade: "Comércio", receitaMensal: centavos(faturamento) }]
  const atual = total(atividades)
  const reparticao = atividades.map((a, i) => (atual > 0 ? a.receitaMensal / atual : Number(i === 0)))
  const ajustadas = atividades.map((a, i) => ({ ...a, receitaMensal: centavos(faturamento * reparticao[i]) }))
  const resto = centavos(faturamento - total(ajustadas))
  const ultima = ajustadas[ajustadas.length - 1]
  return [...ajustadas.slice(0, -1), { ...ultima, receitaMensal: centavos(ultima.receitaMensal + resto) }]
}

/** Simples, Presumido e Real calculam sobre a receita das atividades, não sobre o faturamento: avisa quando divergem. */
export function AvisoReceitaAtividades() {
  const { setValue } = useFormContext<{ regimeTributario: Financeiro["regimeTributario"] }>()
  const salvarRascunho = useSalvarRascunho()
  const leitura = useSomenteLeitura()
  const faturamento = usePlanStore((s) => s.resultado?.faturamento.faturamento)
  const tipo = usePlanStore((s) => s.plano?.financeiro.regimeTributario.tipo)
  const atividades = usePlanStore((s) => s.plano?.financeiro.regimeTributario.atividades)
  if (faturamento === undefined || !atividades || tipo === "MEI") return null

  const informado = total(atividades)
  if (Math.abs(informado - faturamento) < 0.005) return null

  const usarFaturamento = () => {
    setValue("regimeTributario.atividades", ajustarAtividades(atividades, faturamento), { shouldDirty: true })
    salvarRascunho()
  }

  return (
    <div role="note" aria-label="Receita das atividades difere do faturamento" className="flex flex-col gap-3 rounded-lg border border-alerta p-4 sm:flex-row sm:items-center">
      <Warning size={24} weight="duotone" aria-hidden className="shrink-0 text-alerta" />
      <p className="flex-1 text-sm text-texto">
        A soma da receita das atividades ({formatarMoeda(informado)}) é diferente do faturamento do plano ({formatarMoeda(faturamento)}).
        Os impostos do Simples, do Lucro Presumido e do Lucro Real usam a receita das atividades.
      </p>
      <Button type="button" variant="outline" disabled={leitura} onClick={usarFaturamento}>
        Usar o faturamento
      </Button>
    </div>
  )
}