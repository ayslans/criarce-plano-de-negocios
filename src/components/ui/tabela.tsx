import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type Coluna = { titulo: string; numero?: true }

/** A primeira célula é o cabeçalho da linha. As demais seguem a ordem das colunas. */
type Linha = { id: string; celulas: readonly [ReactNode, ...ReactNode[]] }

/** Junto de um gráfico, use `nomeVisivel`. Nas demais, o nome é o título da seção, lido só pelo leitor de tela. */
type Props = { nome: string; nomeVisivel?: boolean; colunas: readonly Coluna[]; linhas: readonly Linha[] }

export function Tabela({ nome, nomeVisivel = false, colunas, linhas }: Props) {
  return (
    <table aria-label={nomeVisivel ? undefined : nome} className="w-full border-collapse text-left text-sm tabular-nums">
      {nomeVisivel && <caption className="pb-2 text-left text-texto-suave">{nome}</caption>}
      <thead>
        <tr className="border-b border-borda align-bottom text-texto-suave">
          {colunas.map(({ titulo, numero }) => (
            <th key={titulo} scope="col" className={cn("px-3 py-2.5 font-semibold", numero && "text-right")}>
              {titulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {linhas.map(({ id, celulas: [titulo, ...valores] }) => (
          <tr key={id} className="border-t border-borda/45 align-top first:border-t-0">
            <th scope="row" className="px-3 py-2.5 font-medium">
              {titulo}
            </th>
            {valores.map((valor, i) => {
              const { titulo: coluna, numero } = colunas[i + 1]
              return (
                <td key={coluna} className={cn("px-3 py-2.5", numero && "text-right whitespace-nowrap")}>
                  {valor}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
