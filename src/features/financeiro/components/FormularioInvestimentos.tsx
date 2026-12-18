"use client"

import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { GrupoInvestimento } from "@/features/financeiro/components/GrupoInvestimento"
import { PrazosEstoques } from "@/features/financeiro/components/PrazosEstoques"
import { ResumoInvestimento } from "@/features/financeiro/components/ResumoInvestimento"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

export function FormularioInvestimentos() {
  const tela = useFormularioSecao({ secao: "financeiro" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Investimentos"
      introducao="Tudo o que o negócio precisa comprar para começar: construções, máquinas, móveis, computadores e veículos, além dos prazos e do estoque inicial."
      blocoAvaliacao="financeiro/investimentos"
    >
      <GrupoInvestimento chave="construcoes" titulo="Construções e reformas" nomeLinha="Construção" rotuloAdicionar="Adicionar construção" max={1} />
      <GrupoInvestimento chave="maquinas" titulo="Máquinas" nomeLinha="Máquina" rotuloAdicionar="Adicionar máquina" max={10} />
      <GrupoInvestimento chave="moveis" titulo="Móveis e utensílios" nomeLinha="Móvel" rotuloAdicionar="Adicionar móvel" max={10} />
      <GrupoInvestimento chave="computadores" titulo="Computadores" nomeLinha="Computador" rotuloAdicionar="Adicionar computador" max={10} />
      <GrupoInvestimento chave="taxaFranquia" titulo="Taxa de franquia" nomeLinha="Taxa" rotuloAdicionar="Adicionar taxa de franquia" max={1} />
      <GrupoInvestimento chave="veiculos" titulo="Veículos" nomeLinha="Veículo" rotuloAdicionar="Adicionar veículo" max={3} />
      <GrupoInvestimento chave="outros" titulo="Outros investimentos" nomeLinha="Item" rotuloAdicionar="Adicionar item" max={10} taxaPorItem />
      <PrazosEstoques />
      <ResumoInvestimento />
    </TelaFormulario>
  )
}
