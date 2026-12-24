import { formatarMoeda } from "@/lib/formatters"
import { cn } from "@/lib/utils"

export type PontoAnual = { ano: string; receita: number; lucro: number }

/** Alternativa em tabela do gráfico, lida por leitores de tela. */
export function TabelaGraficoAnual({ dados }: { dados: PontoAnual[] }) {
  return (
    <div className="sr-only"><table aria-label="Receita e lucro líquido por ano">
      <thead>
        <tr><th scope="col">Ano</th><th scope="col">Receita</th><th scope="col">Lucro líquido</th></tr>
      </thead>
      <tbody>
        {dados.map((d) => (
          <tr key={d.ano}>
            <th scope="row">{d.ano}</th>
            <td>{formatarMoeda(d.receita)}</td>
            <td className={cn(d.lucro < 0 && "text-negativo")}>{formatarMoeda(d.lucro)}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
  )
}
