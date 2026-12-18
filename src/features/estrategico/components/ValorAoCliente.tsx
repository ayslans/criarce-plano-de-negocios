"use client"

import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { POSICOES_CONCORRENCIA } from "@/features/estrategico/campos-marketing"

type Props = { chave: string; rotulo: string; ajuda: string }

export function ValorAoCliente({ chave, rotulo, ajuda }: Props) {
  const base = `produto.${chave}`
  return (
    <div className="flex flex-col gap-3 border-t border-borda pt-4 first:border-t-0 first:pt-0">
      <CampoFormulario nome={`${base}.descricao`} rotulo={rotulo} ajuda={ajuda} tipo="area" />
      <CampoFormulario nome={`${base}.posicao`} rotulo={`${rotulo}: posição frente à concorrência`} tipo="selecao" opcoes={POSICOES_CONCORRENCIA} />
    </div>
  )
}
