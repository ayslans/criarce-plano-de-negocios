import { FormularioParecer } from "@/features/estrategico/components/FormularioParecer"

// O layout do plano só renderiza as telas depois de hidratar a store no cliente.
export const instant = false

export default function Page() {
  return <FormularioParecer />
}
