"use client"

import { CampoValor } from "@/components/shared/CampoValor"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { ColunaTabela } from "@/components/shared/EditableTable"
import { TabelaTotais } from "@/components/shared/TabelaTotais"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { CartaoTabela } from "@/features/financeiro/components/CartaoTabela"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import { usePlanStore } from "@/stores/usePlanStore"

const COLUNAS: readonly ColunaTabela[] = [
  { chave: "cargo", rotulo: "Cargo", tipo: "texto" },
  { chave: "quantidade", rotulo: "Quantidade", tipo: "inteiro" },
  { chave: "salario", rotulo: "Salário", tipo: "moeda" },
]

export function FormularioMaoDeObra() {
  const tela = useFormularioSecao({ secao: "financeiro" })
  const pessoal = usePlanStore((s) => s.resultado?.pessoal)

  return (
    <TelaFormulario
      tela={tela}
      titulo="Mão de obra"
      introducao="A equipe que trabalha no negócio e o pró-labore dos sócios. Os encargos são calculados conforme o regime tributário."
      blocoAvaliacao="financeiro/mao-de-obra"
    >
      <CartaoTabela
        caminho="maoDeObra.funcionarios"
        titulo="Funcionários"
        orientacao={ORIENTACOES_FINANCEIRO.funcionarios}
        descricao="Salário mensal de cada cargo. O total com encargos é calculado pelo plano."
        colunas={COLUNAS}
        nomeLinha="Funcionário"
        rotuloAdicionar="Adicionar funcionário"
        novaLinha={() => ({ cargo: "", quantidade: 1, salario: 0 })}
        max={11}
        rodape={[
          { rotulo: "Folha de pagamento", valor: pessoal?.folha ?? 0 },
          { rotulo: "Encargos", valor: pessoal?.encargos ?? 0 },
          { rotulo: "Total com encargos", valor: pessoal?.totalMaoDeObra ?? 0 },
        ]}
      />
      <CartaoSecao titulo="Pró-labore e encargos" orientacao={ORIENTACOES_FINANCEIRO.proLabore}>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoValor nome="maoDeObra.proLabore" rotulo="Pró-labore mensal" tipo="moeda" />
          <CampoValor nome="maoDeObra.aliquotaInssProLabore" rotulo="INSS sobre o pró-labore" tipo="percentual" />
          <CampoValor
            nome="maoDeObra.aliquotaEncargos"
            rotulo="Alíquota de encargos informada por você"
            ajuda="Deixe em 0,00% para usar a alíquota do regime tributário."
            tipo="percentual"
          />
        </div>
        <TabelaTotais rotulo="Totais de pró-labore" linhas={[{ rotulo: "Pró-labore com INSS", valor: pessoal?.proLaboreComInss ?? 0 }]} />
      </CartaoSecao>
    </TelaFormulario>
  )
}
