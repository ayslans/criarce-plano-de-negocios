"use client"

import { FormProvider } from "react-hook-form"
import { AvaliacaoConsultor } from "@/components/shared/AvaliacaoConsultor"
import { DicaOrientacao } from "@/components/shared/BotaoOrientacao"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { ProvedorRascunho } from "@/components/shared/contexto-rascunho"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import { travaPlano } from "@/stores/trava-plano"
import { usePlanStore } from "@/stores/usePlanStore"
import { Cenarios } from "./Cenarios"
import { GraficoComposicaoCustos } from "./GraficoComposicaoCustos"
import { GraficoReceitaLucro } from "./GraficoReceitaLucro"
import { KpisPlano } from "./KpisPlano"
import { ParametrosIndicadores } from "./ParametrosIndicadores"
import { TabelaDre } from "./TabelaDre"
import { TabelaIndicadores } from "./TabelaIndicadores"

/** Resultados vêm do motor; a única entrada da tela são os parâmetros dos indicadores. */
export function TelaDreIndicadores() {
  const resultado = usePlanStore((s) => s.resultado)
  const travado = usePlanStore((s) => Boolean(s.plano && travaPlano.travado(s.plano.id)))
  const { form, salvarRascunho, somenteLeitura } = useFormularioSecao({ secao: "financeiro" })

  if (!resultado) return null
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="titulo-destaque text-2xl text-texto sm:text-3xl">DRE e indicadores</h1>
        <p className="text-texto-suave">Resumo calculado a partir dos dados financeiros. Só os parâmetros dos indicadores são digitados aqui.</p>
        <DicaOrientacao />
      </header>
      <FormProvider {...form}>
        <ProvedorRascunho value={salvarRascunho}>
          <form noValidate onBlur={salvarRascunho} onSubmit={(e) => e.preventDefault()}>
            <fieldset disabled={somenteLeitura} className="min-w-0">
              <ParametrosIndicadores />
            </fieldset>
          </form>
        </ProvedorRascunho>
      </FormProvider>
      <KpisPlano resultado={resultado} />
      <CartaoSecao titulo="Demonstrativo de resultados (DRE)" descricao="Valores mensais. Abra uma linha para ver o detalhe." orientacao={ORIENTACOES_FINANCEIRO.dre}>
        <TabelaDre linhas={resultado.dre.linhas} expandida={travado} />
      </CartaoSecao>
      <TabelaIndicadores indicadores={resultado.indicadores} />
      <GraficoReceitaLucro resultado={resultado} />
      <GraficoComposicaoCustos resultado={resultado} />
      <Cenarios cenarios={resultado.indicadores.cenarios} />
      <AvaliacaoConsultor blocoId="financeiro/dre-indicadores" />
    </div>
  )
}
