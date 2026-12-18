import { FormularioOperacional } from "@/features/estrategico/components/FormularioOperacional"

// O layout do plano só renderiza as telas depois de hidratar a store no cliente.
export const instant = false

export default function Page() {
  return <FormularioOperacional />
}
