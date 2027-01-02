import { Valor } from "@/components/ui/tabela"
import { formatarMoeda, formatarPercentual } from "@/lib/formatters"

export type LinhaTotal = { rotulo: string; valor: number | null; formato?: "moeda" | "percentual" }

const exibir = ({ valor, formato = "moeda" }: LinhaTotal) => (formato === "moeda" ? formatarMoeda(valor) : formatarPercentual(valor))

/** Subtotais e totais já calculados pelo motor; a tela só os exibe (razão indefinida aparece como n/d). */
export function TabelaTotais({ rotulo, linhas }: { rotulo: string; linhas: readonly LinhaTotal[] }) {
  return (
    <table aria-label={rotulo} className="ml-auto text-sm tabular-nums">
      <tbody>
        {linhas.map((linha) => (
          <tr key={linha.rotulo}>
            <th scope="row" className="py-1 pr-6 text-left font-medium text-texto-suave">
              {linha.rotulo}
            </th>
            <td className="py-1 text-right font-semibold whitespace-nowrap text-texto"><Valor>{exibir(linha)}</Valor></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
