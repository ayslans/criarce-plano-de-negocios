import { useEffect } from "react"
import { irParaEntrada } from "@/features/plano/cliente-planos"
import { planoPorSalvar, usePlanStore } from "@/stores/usePlanStore"

/** Com a sessão expirada, leva à entrada. Devolve o id de um plano com edições pendentes, aberto ou deixado, se houver. */
export function useSessaoExpirada(expirou: boolean): string | undefined {
  const planoPendente = usePlanStore(planoPorSalvar)

  // Com edições pendentes a navegação completa as apagaria: nesse caso a tela só avisa.
  useEffect(() => {
    if (expirou && !planoPendente) irParaEntrada()
  }, [expirou, planoPendente])

  return planoPendente
}
