"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { ListaDinamica } from "@/components/shared/ListaDinamica"
import { ORIENTACOES_MERCADO } from "@/features/mercado/orientacoes"
import { CAMPOS_FORNECEDOR } from "@/features/mercado/campos-mercado"

const itemVazio = () => ({ produtoInsumo: "", fornecedores: "", periodicidadeCompra: "", volumesMinimos: "", condicoesPagamentoEntrega: "", outras: "" })

export function SecaoFornecedores() {
  return (
    <CartaoSecao titulo="Fornecedores" orientacao={ORIENTACOES_MERCADO.fornecedores} descricao="Quem abastece o negócio e em que condições. Até 19 itens.">
      <ListaDinamica
        nome="fornecedores"
        max={19}
        novoItem={itemVazio}
        rotuloAdicionar="Adicionar fornecedor"
        rotuloRemover={(i) => `Remover fornecedor ${i + 1}`}
        textoVazio="Nenhum fornecedor adicionado."
        renderItem={(i) => (
          <div className="rounded-xl border border-borda p-4">
            <GrupoCampos campos={CAMPOS_FORNECEDOR.map((c) => ({ ...c, rotulo: `${c.rotulo} (fornecedor ${i + 1})` }))} prefixo={`fornecedores.${i}`} />
          </div>
        )}
      />
    </CartaoSecao>
  )
}
