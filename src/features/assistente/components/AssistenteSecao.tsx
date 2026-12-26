"use client"

import { useFormContext, type FieldValues } from "react-hook-form"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { BLOCOS, type BlocoAssistido, type BlocoId, type Rascunho } from "@/features/assistente/blocos"
import { pedirSugestao } from "@/features/assistente/cliente"
import { DialogoAssistente } from "@/features/assistente/components/DialogoAssistente"
import { usePlanStore } from "@/stores/usePlanStore"

type ItemLista = { texto: string }

/** O assistente de um cartão do plano. Só aparece com a edição aberta. */
export function AssistenteSecao({ bloco }: { bloco: BlocoId }) {
  const { titulo, campos }: BlocoAssistido = BLOCOS[bloco]
  const { getValues, setValue } = useFormContext<FieldValues>()
  const salvarRascunho = useSalvarRascunho()
  const planoId = usePlanStore((s) => s.plano?.id)
  const leitura = useSomenteLeitura()
  if (leitura) return null

  // Na FOFA, cada item do formulário é um objeto { texto }.
  const lerTextos = (id: string): string[] => {
    const valor = getValues(id) as string | ItemLista[]
    const textos = Array.isArray(valor) ? valor.map((i) => i.texto) : [valor]
    return textos.filter((t) => t.trim())
  }

  // A API recusa mais de 30 textos por campo.
  const pedir = (atuais: Rascunho, signal: AbortSignal) =>
    pedirSugestao(planoId!, bloco, Object.fromEntries(Object.entries(atuais).map(([id, textos]) => [id, textos.slice(0, 30)])), signal)

  const aplicar = (escolhidos: Rascunho) => {
    for (const { id, lista } of campos) {
      const textos = escolhidos[id]
      if (!textos) continue
      const valor = lista ? [...lerTextos(id), ...textos].map((texto) => ({ texto })) : textos[0]
      setValue(id, valor, { shouldDirty: true, shouldValidate: true })
    }
    salvarRascunho()
  }

  return (
    <DialogoAssistente
      titulo={titulo}
      campos={campos}
      lerAtuais={() => Object.fromEntries(campos.map(({ id }) => [id, lerTextos(id)]))}
      pedir={pedir}
      aplicar={aplicar}
    />
  )
}
