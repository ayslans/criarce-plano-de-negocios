"use client"

import { Printer } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { GraficoComposicaoCustos } from "@/features/financeiro/components/GraficoComposicaoCustos"
import { GraficoReceitaLucro } from "@/features/financeiro/components/GraficoReceitaLucro"
import { Cenarios } from "@/features/financeiro/components/Cenarios"
import { KpisPlano } from "@/features/financeiro/components/KpisPlano"
import { TabelaDre } from "@/features/financeiro/components/TabelaDre"
import { TabelaIndicadores } from "@/features/financeiro/components/TabelaIndicadores"
import { calcularPlano } from "@/engine"
import { usePlanStore } from "@/stores/usePlanStore"
import type { BusinessPlan } from "@/types/business-plan"
import { AvaliacoesEtapa } from "./AvaliacoesEtapa"
import { BlocoTexto } from "./BlocoTexto"
import { CapaRelatorio } from "./CapaRelatorio"
import { EtapaRelatorio } from "./EtapaRelatorio"

const imprimir = () => window.print()

/** `leitura` mostra um plano sem torná-lo o plano aberto para edição. */
export function Relatorio({ leitura }: { leitura?: BusinessPlan }) {
  const aberto = usePlanStore((s) => s.plano)
  const calculado = usePlanStore((s) => s.resultado)
  const plano = leitura ?? aberto
  const resultado = leitura ? calcularPlano(leitura) : calculado
  if (!plano) return null
  const { avaliacoes } = plano
  const { empresa, cliente } = plano.capa

  return (
    <article className="relatorio mx-auto flex w-full max-w-5xl flex-col gap-8">
      <div className="flex justify-end print:hidden">
        <Button className="min-h-11" onClick={imprimir}>
          <Printer size={16} aria-hidden />
          Imprimir ou salvar PDF
        </Button>
      </div>
      <CapaRelatorio
        rotulo="Plano de Negócios"
        nome={empresa.trim() || plano.nome}
        linha={cliente.trim() ? `Empreendedor: ${cliente}` : undefined}
        atualizadoEm={plano.atualizadoEm}
        frase={
          <>
            Seu plano que <span className="text-verde-ceara">impulsiona</span> o Ceará
          </>
        }
        Titulo={leitura ? "p" : "h1"}
      />
      <EtapaRelatorio numero={1} nome="Identificação" primeira>
        <BlocoTexto valor={plano.sumario} />
        <AvaliacoesEtapa numero={1} avaliacoes={avaliacoes} />
      </EtapaRelatorio>
      <EtapaRelatorio numero={2} nome="Mercado">
        <BlocoTexto valor={plano.mercado} />
        <AvaliacoesEtapa numero={2} avaliacoes={avaliacoes} />
      </EtapaRelatorio>
      <EtapaRelatorio numero={3} nome="Marketing">
        <BlocoTexto valor={{ fofa: plano.fofa, marketing: plano.marketing }} />
        <AvaliacoesEtapa numero={3} avaliacoes={avaliacoes} />
      </EtapaRelatorio>
      <EtapaRelatorio numero={4} nome="Operacional">
        <BlocoTexto valor={plano.operacional} />
        <AvaliacoesEtapa numero={4} avaliacoes={avaliacoes} />
      </EtapaRelatorio>
      <EtapaRelatorio numero={5} nome="Financeiro">
        {resultado && (
          // Largura fixa na impressão (a área útil do A4 com margens de 16 mm): sem ela o ResponsiveContainer mede o contêiner em reflow e o gráfico colapsa. Mais larga, o navegador reduz a página inteira.
          <div className="flex flex-col gap-6 print:w-[178mm]">
            <KpisPlano resultado={resultado} />
            <TabelaDre linhas={resultado.dre.linhas} expandida />
            <TabelaIndicadores indicadores={resultado.indicadores} />
            <div className="print:break-inside-avoid"><GraficoReceitaLucro resultado={resultado} /></div>
            <div className="print:break-inside-avoid"><GraficoComposicaoCustos resultado={resultado} /></div>
            <Cenarios cenarios={resultado.indicadores.cenarios} />
          </div>
        )}
        <AvaliacoesEtapa numero={5} avaliacoes={avaliacoes} />
      </EtapaRelatorio>
      {plano.parecer.texto.trim() !== "" && (
        <EtapaRelatorio numero={6} nome="Parecer do consultor">
          <p className="whitespace-pre-line text-texto">{plano.parecer.texto}</p>
        </EtapaRelatorio>
      )}
    </article>
  )
}

