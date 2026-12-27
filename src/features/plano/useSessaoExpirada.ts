import { useEffect } from "react"
import { irParaEntrada } from "@/features/plano/cliente-planos"
import { usePendencia } from "@/stores/pendencias"

/** Com a sessão expirada, leva à entrada. Devolve o texto que só existe nesta aba, em um plano ou documento, se houver. */
export function useSessaoExpirada(expirou: boolean): ReturnType<typeof usePendencia> {
  const pendencia = usePendencia()

  // Com edições pendentes a navegação completa as apagaria: nesse caso a tela só avisa.
  useEffect(() => {
    if (expirou && !pendencia) irParaEntrada()
  }, [expirou, pendencia])

  return pendencia
}
