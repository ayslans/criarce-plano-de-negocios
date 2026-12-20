"use client"

import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AnoSazonal } from "@/features/financeiro/components/AnoSazonal"
import { ReplicarAno } from "@/features/financeiro/components/ReplicarAno"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

const ANOS = [0, 1, 2, 3, 4]

export function FormularioSazonalidade() {
  const tela = useFormularioSecao({ secao: "financeiro" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Sazonalidade"
      introducao="Como as vendas variam ao longo dos 5 primeiros anos. O índice multiplica o faturamento médio de cada mês."
      blocoAvaliacao="financeiro/sazonalidade"
    >
      <CartaoSecao titulo="Início da atividade" orientacao={ORIENTACOES_FINANCEIRO.inicio}>
        <div className="max-w-xs">
          <CampoFormulario nome="dataInicio" rotulo="Data de início" tipo="data" />
        </div>
      </CartaoSecao>
      <CartaoSecao
        titulo="Projeção por ano"
        descricao="Ajuste o Ano 1 e replique para os demais anos, se quiser."
        orientacao={ORIENTACOES_FINANCEIRO.projecao}
      >
        <ReplicarAno />
        <Tabs defaultValue={0}>
          <TabsList aria-label="Anos da projeção">
            {ANOS.map((ano) => (
              <TabsTrigger key={ano} value={ano}>
                Ano {ano + 1}
              </TabsTrigger>
            ))}
          </TabsList>
          {ANOS.map((ano) => (
            <TabsContent key={ano} value={ano}>
              <AnoSazonal ano={ano} />
            </TabsContent>
          ))}
        </Tabs>
      </CartaoSecao>
    </TelaFormulario>
  )
}
