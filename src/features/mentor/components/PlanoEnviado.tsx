import { Relatorio } from "@/features/plano/components/Relatorio"
import type { BusinessPlan } from "@/types/business-plan"

/**
 * O bloco segura a largura: como item direto da grade, o relatório tomaria a da maior tabela.
 * O corte vale para a tabela oculta dos gráficos, que não encolhe.
 */
export const PlanoEnviado = ({ plano }: { plano: BusinessPlan }) => (
  <div className="relative min-w-0 overflow-x-clip print:overflow-x-visible">
    <Relatorio leitura={plano} />
  </div>
)
