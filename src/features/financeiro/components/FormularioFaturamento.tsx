"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { TabelaTotais } from "@/components/shared/TabelaTotais"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import type { ColunaTabela } from "@/components/shared/EditableTable"
import { CartaoTabela } from "@/features/financeiro/components/CartaoTabela"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import { usePlanStore } from "@/stores/usePlanStore"

const COLUNAS: readonly ColunaTabela[] = [
  { chave: "descricao", rotulo: "Descrição", tipo: "texto" },
  { chave: "quantidade", rotulo: "Quantidade", tipo: "decimal" },
  { chave: "custoUnitario", rotulo: "Custo unitário", tipo: "moeda" },
  { chave: "preco", rotulo: "Preço de venda", tipo: "moeda" },
]

const novaVenda = () => ({ descricao: "", quantidade: 0, custoUnitario: 0, preco: 0 })

export function FormularioFaturamento() {
  const tela = useFormularioSecao({ secao: "financeiro" })
  const faturamento = usePlanStore((s) => s.resultado?.faturamento)
  return (
    <TelaFormulario
      tela={tela}
      titulo="Faturamento"
      introducao="O que o negócio vende em um mês típico: quantidade, custo e preço de cada produto e serviço."
      blocoAvaliacao="financeiro/faturamento"
    >
      <CartaoTabela
        caminho="faturamento.produtos"
        colunas={COLUNAS}
        novaLinha={novaVenda}
        titulo="Produtos"
        orientacao={ORIENTACOES_FINANCEIRO.produtos}
        descricao="Mercadorias vendidas. O custo unitário forma o custo das mercadorias vendidas (CMV)."
        nomeLinha="Produto"
        rotuloAdicionar="Adicionar produto"
        max={101}
        rodape={[
          { rotulo: "Total de vendas de produtos", valor: faturamento?.produtos ?? 0 },
          { rotulo: "Custo das mercadorias vendidas", valor: faturamento?.cmv ?? 0 },
        ]}
      />
      <CartaoTabela
        caminho="faturamento.servicos"
        colunas={COLUNAS}
        novaLinha={novaVenda}
        titulo="Serviços"
        orientacao={ORIENTACOES_FINANCEIRO.servicos}
        descricao="Serviços prestados. O custo unitário forma o custo dos serviços vendidos (CDS)."
        nomeLinha="Serviço"
        rotuloAdicionar="Adicionar serviço"
        max={64}
        rodape={[
          { rotulo: "Total de vendas de serviços", valor: faturamento?.servicos ?? 0 },
          { rotulo: "Custo dos serviços vendidos", valor: faturamento?.cds ?? 0 },
        ]}
      />
      <CartaoSecao titulo="Resumo do faturamento" orientacao={ORIENTACOES_FINANCEIRO.resumoFaturamento}>
        <TabelaTotais rotulo="Totais do faturamento" linhas={[{ rotulo: "Total do faturamento", valor: faturamento?.faturamento ?? 0 }]} />
      </CartaoSecao>
    </TelaFormulario>
  )
}
