"use client"

import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { OCUPACOES_MEI } from "@/engine/tabelas/ocupacoes-mei"

const LISTA = "ocupacoes-mei"

/** O motor procura a ocupação na tabela do MEI pelo nome; a lista de sugestões evita erro de digitação. */
export function CampoOcupacaoMei() {
  return (
    <div>
      <CampoFormulario
        nome="regimeTributario.ocupacao"
        rotulo="Ocupação do MEI"
        ajuda="Escolha uma sugestão da lista para o valor do DAS ser encontrado."
        list={LISTA}
      />
      <datalist id={LISTA}>
        {OCUPACOES_MEI.map(([ocupacao]) => (
          <option key={ocupacao} value={ocupacao} />
        ))}
      </datalist>
    </div>
  )
}
