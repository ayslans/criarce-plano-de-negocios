import { useEffect } from "react"
import { irParaEntrada } from "@/features/plano/cliente-planos"
import { usePlanStore } from "@/stores/usePlanStore"

/** Com a sessão expirada, leva à entrada. Devolve o id do plano com edições pendentes, se houver. */
export function useSessaoExpirada(expirou: boolean): string | undefined {
  const planoPendente = usePlanStore((s) => (s.dirty.size > 0 ? s.plano?.id : undefined))

  // Com edições pendentes a navegação completa as apagaria: nesse caso a tela só avisa.
  useEffect(() => {
    if (expirou && !planoPendente) irParaEntrada()
  }, [expirou, planoPendente])

  return planoPendente
}
