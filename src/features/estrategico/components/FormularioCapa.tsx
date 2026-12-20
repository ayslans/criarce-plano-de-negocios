"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { CampoDef } from "@/components/shared/CampoFormulario"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

const CAMPOS: readonly CampoDef[] = [
  { nome: "empresa", rotulo: "Nome da empresa", ajuda: "Como o negócio será conhecido pelos clientes." },
  { nome: "cliente", rotulo: "Nome do empreendedor", ajuda: "Pessoa responsável pelo plano." },
]

export function FormularioCapa() {
  const tela = useFormularioSecao({ secao: "capa" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Capa"
      introducao="Este plano nasce das informações levantadas por você. Quanto mais fiéis os dados, mais útil ele será. Analise com calma os pontos fortes e as ameaças do seu futuro negócio: o papel do empreendedor é decisivo para o sucesso."
    >
      <CartaoSecao titulo="Identificação do plano" orientacao={ORIENTACOES_ESTRATEGICO.capa}>
        <GrupoCampos campos={CAMPOS} />
      </CartaoSecao>
    </TelaFormulario>
  )
}
