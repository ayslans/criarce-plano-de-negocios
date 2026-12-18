import { FormularioMercado } from "@/features/mercado/components/FormularioMercado"

// O layout do plano só renderiza as telas depois de hidratar a store no cliente.
export const instant = false

export default function Page() {
  return <FormularioMercado />
}
