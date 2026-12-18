import { ChecklistCompletude } from "@/features/plano/components/ChecklistCompletude"
import { FormularioParecer } from "@/features/estrategico/components/FormularioParecer"

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <ChecklistCompletude />
      <FormularioParecer />
    </div>
  )
}
