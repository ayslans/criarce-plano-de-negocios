import { ChecklistCompletude } from "@/features/plano/components/ChecklistCompletude"
import { FormularioParecer } from "@/features/estrategico/components/FormularioParecer"

// O layout do plano só renderiza as telas depois de hidratar a store no cliente.
export const instant = false

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <ChecklistCompletude />
      <FormularioParecer />
    </div>
  )
}
