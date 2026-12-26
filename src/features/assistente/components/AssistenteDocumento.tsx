"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import { camposDoDocumento } from "@/features/assistente/blocos"
import { pedirSugestaoDoDocumento } from "@/features/assistente/cliente"
import { DialogoAssistente } from "@/features/assistente/components/DialogoAssistente"
import { agendarTexto } from "@/features/documentos/salvar-textos"
import type { SecaoDocumento, TipoDeTexto } from "@/features/documentos/secoes"
import { editarTexto, mudarSecao, secaoEmEdicao, type EmEdicao } from "@/stores/useTextosStore"

// São as seções em que se escreve quem faz e quem aprova.
const COM_PESSOAS = ["tarefas", "aprovacao"]

/** O assistente de uma seção do Documento de Requisitos ou do Levantamento Técnico. */
export function AssistenteDocumento({ tipo, secao }: { tipo: TipoDeTexto; secao: SecaoDocumento }) {
  const queryClient = useQueryClient()
  const enviada = useRef<EmEdicao>(undefined)
  const { campo, titulo } = secao

  function aplicar(texto: string | undefined) {
    if (texto === undefined) return
    const { atual, base } = enviada.current!
    // Um colega salvou esta seção com o diálogo aberto: com a base antiga, o servidor pede a escolha entre os dois textos.
    if (secaoEmEdicao(tipo, campo)?.atual !== atual) mudarSecao(tipo, campo, () => ({ base }))
    editarTexto(tipo, campo, texto)
    agendarTexto(queryClient, tipo, campo, 0)
  }

  return (
    <DialogoAssistente
      titulo={titulo}
      campos={camposDoDocumento(secao)}
      observacao={COM_PESSOAS.includes(campo) ? "Prefira funções a nomes de pessoas." : undefined}
      lerAtuais={() => {
        enviada.current = secaoEmEdicao(tipo, campo)
        const atual = enviada.current?.atual ?? ""
        return { [campo]: atual.trim() ? [atual] : [] }
      }}
      pedir={(atuais, signal) => pedirSugestaoDoDocumento(tipo, campo, atuais[campo][0] ?? "", signal)}
      aplicar={(escolhidos) => aplicar(escolhidos[campo]?.[0])}
    />
  )
}
