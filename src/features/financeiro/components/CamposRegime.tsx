"use client"

import { useWatch } from "react-hook-form"
import { CampoValor } from "@/components/shared/CampoValor"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { ColunaTabela } from "@/components/shared/EditableTable"
import { AvisoReceitaAtividades } from "@/features/financeiro/components/AvisoReceitaAtividades"
import { CampoOcupacaoMei } from "@/features/financeiro/components/CampoOcupacaoMei"
import { CartaoTabela } from "@/features/financeiro/components/CartaoTabela"
import { SeletorRegime } from "@/features/financeiro/components/SeletorRegime"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { ATIVIDADES_SIMPLES } from "@/features/financeiro/schema"

const OPCOES_ATIVIDADE = ATIVIDADES_SIMPLES.map((a) => ({ valor: a, rotulo: a }))

const COLUNAS: readonly ColunaTabela[] = [
  { chave: "atividade", rotulo: "Atividade", tipo: "selecao", opcoes: OPCOES_ATIVIDADE },
  { chave: "receitaMensal", rotulo: "Receita mensal", tipo: "moeda" },
]

/** Escolha do regime e dados que cada regime exige (ocupação, ISS, ICMS e atividades). */
export function CamposRegime() {
  const tipo = useWatch({ name: "regimeTributario.tipo" }) as string
  const lucro = tipo === "PRESUMIDO" || tipo === "REAL"
  return (
    <>
      <CartaoSecao
        titulo="Regime tributário"
        descricao="Escolha o regime e compare o resultado nas quatro colunas abaixo."
        orientacao={ORIENTACOES_FINANCEIRO.regime}
      >
        <SeletorRegime />
        {tipo === "MEI" && <CampoOcupacaoMei />}
        {lucro && (
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoValor nome="regimeTributario.aliquotaIss" rotulo="Alíquota de ISS" tipo="percentual" />
            <CampoValor nome="regimeTributario.icmsVendasSulSudeste" rotulo="Vendas com ICMS para Sul e Sudeste" tipo="moeda" />
            <CampoValor nome="regimeTributario.icmsVendasNorteNordeste" rotulo="Vendas com ICMS para Norte e Nordeste" tipo="moeda" />
            <CampoValor nome="regimeTributario.icmsComprasSulSudeste" rotulo="Compras com ICMS de Sul e Sudeste" tipo="moeda" />
            <CampoValor nome="regimeTributario.icmsComprasNorteNordeste" rotulo="Compras com ICMS de Norte e Nordeste" tipo="moeda" />
          </div>
        )}
      </CartaoSecao>
      <CartaoTabela
        caminho="regimeTributario.atividades"
        titulo="Atividades"
        orientacao={ORIENTACOES_FINANCEIRO.atividades}
        descricao="Divida a receita mensal entre as atividades do negócio. O anexo e as alíquotas saem da atividade escolhida."
        colunas={COLUNAS}
        nomeLinha="Atividade"
        rotuloAdicionar="Adicionar atividade"
        novaLinha={() => ({ atividade: "Comércio", receitaMensal: 0 })}
        max={12}
      >
        <AvisoReceitaAtividades />
      </CartaoTabela>
    </>
  )
}
