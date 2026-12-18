import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"

// O layout do plano só renderiza as telas depois de hidratar a store no cliente.
export const instant = false

export default function Page() {
  return <FormularioFofa />
}
