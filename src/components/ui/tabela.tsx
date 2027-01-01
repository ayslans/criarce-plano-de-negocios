import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** Cabeçalho de coluna de todas as tabelas, inclusive as que têm marcação própria. */
export const estiloCabecalho = "border-b border-borda font-semibold text-texto-suave"

/** Valor já formatado. Decide pelo texto, para um resíduo que arredonda para zero não ficar na cor do negativo. */
export const Valor = ({ children }: { children: string }) => <span className={cn(children.startsWith("-") && "text-negativo")}>{children}</span>

type Coluna = { titulo: string; numero?: true }

/** A primeira célula é o cabeçalho da linha. As demais seguem a ordem das colunas. */
type Linha = { id: string; celulas: readonly [ReactNode, ...ReactNode[]] }

/** Junto de um gráfico, use `nomeVisivel`. Nas demais, o nome é o título da seção, lido só pelo leitor de tela. */
type Props = { nome: string; nomeVisivel?: boolean; colunas: readonly Coluna[]; linhas: readonly Linha[] }

/** Com quatro colunas ou mais, cada linha vira um bloco quando a tabela fica estreita (`.tabela-empilha`, em globals.css). */
export function Tabela({ nome, nomeVisivel = false, colunas, linhas }: Props) {
  const empilha = colunas.length > 3
  // Os papéis são explícitos porque, em bloco, o CSS troca o display e alguns navegadores deixam de anunciar a tabela.
  return (
    <div className="tabela-caixa">
      <table role="table" aria-label={nomeVisivel ? undefined : nome} className={cn("tabela-leitura w-full border-collapse text-left text-sm tabular-nums", empilha && "tabela-empilha")}>
        {nomeVisivel && <caption className="pb-2 text-left text-texto-suave">{nome}</caption>}
        <thead role="rowgroup">
          <tr role="row" className="align-bottom">
            {/* A posição é a chave: títulos arredondados, como "50% do previsto", podem se repetir. */}
            {colunas.map(({ titulo, numero }, i) => (
              <th key={i} scope="col" role="columnheader" className={cn(estiloCabecalho, "px-3 py-2.5 print:py-2", numero && "text-right")}>
                {titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {linhas.map(({ id, celulas: [titulo, ...valores] }) => (
            <tr key={id} role="row" className="border-t border-borda/45 align-top first:border-t-0">
              <th scope="row" role="rowheader" className="px-3 py-2.5 print:py-2 font-medium">
                {titulo}
              </th>
              {valores.map((valor, i) => {
                const { titulo: coluna, numero } = colunas[i + 1]
                return (
                  <td key={i} role="cell" className={cn("px-3 py-2.5 print:py-2", numero && "text-right whitespace-nowrap")}>
                    {empilha && <span aria-hidden="true" className="tabela-rotulo">{coluna}</span>}
                    {valor}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
