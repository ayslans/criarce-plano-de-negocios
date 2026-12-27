"use client"

import { useFormContext } from "react-hook-form"
import { CampoValor } from "@/components/shared/CampoValor"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { estiloLeitura } from "@/components/shared/CampoFormulario"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { cn } from "@/lib/utils"
import type { Financeiro } from "@/types/business-plan"

const METODOS = [
  { valor: "CICLO_FINANCEIRO", rotulo: "Ciclo financeiro" },
  { valor: "SALDO_BALANCO", rotulo: "Saldo do balanço" },
] as const

const FATORES = [0, 1, 2, 3] as const

/** Parâmetros de `financeiro.indicadores`; precisa estar dentro do formulário da seção financeiro. */
export function ParametrosIndicadores() {
  const { setValue, register } = useFormContext<{ indicadores: Financeiro["indicadores"] }>()
  const salvarRascunho = useSalvarRascunho()
  const leitura = useSomenteLeitura()
  const trocarMetodo = (metodo: string) => {
    setValue("indicadores.capitalGiro", metodo as Financeiro["indicadores"]["capitalGiro"], { shouldDirty: true })
    salvarRascunho()
  }

  return (
    <CartaoSecao
      titulo="Parâmetros dos indicadores"
      descricao="Valores usados nos indicadores, na realização do previsto e na simulação de cenários."
      orientacao={ORIENTACOES_FINANCEIRO.parametros}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CampoValor nome="indicadores.tma" rotulo="Taxa mínima de atratividade (TMA)" tipo="percentual" ajuda="Taxa anual usada no VPL e como chute da TIR." />
        <CampoValor nome="indicadores.diasUteis" rotulo="Dias úteis por mês" tipo="inteiro" />
        <CampoValor nome="indicadores.lucroDesejado" rotulo="Lucro mensal desejado" tipo="moeda" ajuda="Define o ponto de equilíbrio econômico." />
        <CampoValor nome="indicadores.acrescimoPreco" rotulo="Percentual dos cenários" tipo="percentual" ajuda="Acréscimo de preço e de vendas e redução dos custos." />
        <CampoValor nome="indicadores.descontoPolitica" rotulo="Desconto da política comercial" tipo="percentual" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="indicadores-capital-giro" className="text-sm font-medium text-texto">
            Método do capital de giro
          </label>
          <select
            id="indicadores-capital-giro"
            {...register("indicadores.capitalGiro", { onChange: (e) => trocarMetodo(e.target.value) })}
            disabled={leitura}
            className={cn("w-full rounded-md border border-borda bg-superficie-elevada px-3 py-2 text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco", estiloLeitura)}
          >
            {METODOS.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.rotulo}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FATORES.map((i) => (
          <CampoValor key={i} nome={`indicadores.realizacaoPrevisto.${i}`} rotulo={`Realização do previsto, cenário ${i + 1}`} tipo="percentual" />
        ))}
      </div>
    </CartaoSecao>
  )
}