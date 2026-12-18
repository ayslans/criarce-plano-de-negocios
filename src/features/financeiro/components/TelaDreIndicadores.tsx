"use client"

import { useEffect } from "react"
import { AvaliacaoConsultor } from "@/components/shared/AvaliacaoConsultor"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { usePlanStore } from "@/stores/usePlanStore"
import { useSalvarTela } from "@/stores/useSalvarTela"
import { Cenarios } from "./Cenarios"
import { GraficoComposicaoCustos } from "./GraficoComposicaoCustos"
import { GraficoReceitaLucro } from "./GraficoReceitaLucro"
import { KpisPlano } from "./KpisPlano"
import { TabelaDre } from "./TabelaDre"

const aoSalvar = () => true

/** Tela somente leitura: tudo vem do motor; "Salvar e continuar" avança sem validação. */
export function TelaDreIndicadores() {
  const resultado = usePlanStore((s) => s.resultado)
  const registrar = useSalvarTela((s) => s.registrar)
  useEffect(() => {
    registrar(aoSalvar)
    return () => registrar(null)
  }, [registrar])

  if (!resultado) return null
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-bold text-texto">DRE e indicadores</h1>
        <p className="text-texto-suave">Resumo calculado a partir dos dados financeiros. Nada aqui é digitado: ajuste as telas anteriores.</p>
      </header>
      <KpisPlano resultado={resultado} />
      <CartaoSecao titulo="Demonstrativo de resultados (DRE)" descricao="Valores mensais. Abra uma linha para ver o detalhe.">
        <TabelaDre linhas={resultado.dre.linhas} />
      </CartaoSecao>
      <GraficoReceitaLucro resultado={resultado} />
      <GraficoComposicaoCustos resultado={resultado} />
      <Cenarios cenarios={resultado.indicadores.cenarios} />
      <AvaliacaoConsultor blocoId="financeiro/dre-indicadores" />
    </div>
  )
}
