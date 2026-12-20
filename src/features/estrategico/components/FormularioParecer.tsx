"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

export function FormularioParecer() {
  const tela = useFormularioSecao({ secao: "parecer" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Parecer do consultor"
      introducao="Espaço para as observações finais do consultor sobre o plano como um todo."
    >
      <CartaoSecao titulo="Observações do consultor" orientacao={ORIENTACOES_ESTRATEGICO.parecer}>
        <GrupoCampos
          campos={[
            {
              nome: "texto",
              rotulo: "Observações",
              ajuda: "Registre pontos fortes, ajustes sugeridos e próximos passos para o empreendedor.",
              tipo: "area",
            },
          ]}
        />
      </CartaoSecao>
    </TelaFormulario>
  )
}
