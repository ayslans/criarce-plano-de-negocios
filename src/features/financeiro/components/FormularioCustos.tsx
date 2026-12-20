"use client"

import { CampoValor } from "@/components/shared/CampoValor"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { TabelaTotais } from "@/components/shared/TabelaTotais"
import type { ColunaTabela } from "@/components/shared/EditableTable"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { CamposCustosFixos } from "@/features/financeiro/components/CamposCustosFixos"
import { CartaoTabela } from "@/features/financeiro/components/CartaoTabela"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import { usePlanStore } from "@/stores/usePlanStore"

const COLUNAS_VALOR: readonly ColunaTabela[] = [
  { chave: "descricao", rotulo: "Descrição", tipo: "texto" },
  { chave: "valor", rotulo: "Valor mensal", tipo: "moeda" },
]

const COLUNAS_PERCENTUAIS: readonly ColunaTabela[] = [
  { chave: "descricao", rotulo: "Descrição", tipo: "texto" },
  { chave: "percentualFaturamento", rotulo: "Parte do faturamento", tipo: "percentual" },
  { chave: "percentualComissao", rotulo: "Percentual sobre essa parte", tipo: "percentual" },
]

const novoValor = () => ({ descricao: "", valor: 0 })
const novoPercentual = () => ({ descricao: "", percentualFaturamento: 0, percentualComissao: 0 })

export function FormularioCustos() {
  const tela = useFormularioSecao({ secao: "financeiro" })
  const custos = usePlanStore((s) => s.resultado?.outrosCV)
  return (
    <TelaFormulario
      tela={tela}
      titulo="Custos"
      introducao="Os gastos fixos do mês e os custos que variam com as vendas, como comissões, taxas de cartão e inadimplência."
      blocoAvaliacao="financeiro/custos"
    >
      <CamposCustosFixos />
      <CartaoTabela
        caminho="custosFixos.outros"
        titulo="Outros custos fixos"
        orientacao={ORIENTACOES_FINANCEIRO.outrosFixos}
        colunas={COLUNAS_VALOR}
        nomeLinha="Custo"
        rotuloAdicionar="Adicionar custo fixo"
        novaLinha={novoValor}
        max={35}
      />
      <CartaoTabela
        caminho="outrosCustosVariaveis.comissoes"
        titulo="Comissões"
        orientacao={ORIENTACOES_FINANCEIRO.comissoes}
        descricao="Percentual do faturamento pago como comissão."
        colunas={COLUNAS_PERCENTUAIS}
        nomeLinha="Comissão"
        rotuloAdicionar="Adicionar comissão"
        novaLinha={novoPercentual}
        max={10}
        rodape={[{ rotulo: "Total de comissões", valor: custos?.comissoes ?? 0 }]}
      />
      <CartaoTabela
        caminho="outrosCustosVariaveis.cartoes"
        titulo="Cartões"
        orientacao={ORIENTACOES_FINANCEIRO.cartoes}
        descricao="Taxas cobradas pelas operadoras sobre as vendas no cartão."
        colunas={COLUNAS_PERCENTUAIS}
        nomeLinha="Cartão"
        rotuloAdicionar="Adicionar cartão"
        novaLinha={novoPercentual}
        max={8}
        rodape={[{ rotulo: "Total de taxas de cartão", valor: custos?.cartoes ?? 0 }]}
      />
      <CartaoSecao titulo="Inadimplência" descricao="Parte do faturamento que o negócio espera não receber." orientacao={ORIENTACOES_FINANCEIRO.inadimplencia}>
        <CampoValor nome="outrosCustosVariaveis.inadimplencia" rotulo="Inadimplência sobre o faturamento" tipo="percentual" />
        <TabelaTotais rotulo="Totais de inadimplência" linhas={[{ rotulo: "Total de inadimplência", valor: custos?.inadimplencia ?? 0 }]} />
      </CartaoSecao>
      <CartaoTabela
        caminho="outrosCustosVariaveis.outros"
        titulo="Outros custos variáveis"
        orientacao={ORIENTACOES_FINANCEIRO.outrosVariaveis}
        colunas={COLUNAS_VALOR}
        nomeLinha="Custo variável"
        rotuloAdicionar="Adicionar custo variável"
        novaLinha={novoValor}
        max={10}
        rodape={[{ rotulo: "Total de outros custos variáveis", valor: custos?.outros ?? 0 }]}
      />
    </TelaFormulario>
  )
}
