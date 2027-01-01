"use client"

import { Plus, Trash } from "@phosphor-icons/react"
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import type { UseFieldArrayReturn } from "react-hook-form"
import { CampoFormulario, type OpcaoCampo } from "@/components/shared/CampoFormulario"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { CampoValor, type TipoValor } from "@/components/shared/CampoValor"
import { Button } from "@/components/ui/button"
import { estiloCabecalho } from "@/components/ui/tabela"
import { TabelaTotais, type LinhaTotal } from "@/components/shared/TabelaTotais"
import { cn } from "@/lib/utils"

export type ColunaTabela = { chave: string; rotulo: string; alinharDireita?: boolean } & (
  | { tipo: TipoValor | "texto" }
  | { tipo: "selecao"; opcoes: readonly OpcaoCampo[] }
  /** Valor calculado pelo motor, somente leitura. */
  | { tipo: "leitura"; valor: (linha: number) => ReactNode }
  /** Controle próprio; `caminho` já aponta para o campo da linha. */
  | { tipo: "personalizado"; celula: (caminho: string, rotulo: string, tabIndex: number) => ReactNode }
) & {
    /** Caminho do campo no formulário; padrão `${nome}.${linha}.${chave}`. */
    caminho?: (linha: number) => string
  }

type Props = {
  /** Caminho do array no formulário (os itens são objetos). */
  nome: string
  /** Nome acessível da tabela. */
  rotuloTabela: string
  colunas: readonly ColunaTabela[]
  /** Retorno de `useFieldArray`; sem `append` e `remove` a tabela tem linhas fixas. */
  linhas: Pick<UseFieldArrayReturn, "fields"> & Partial<Pick<UseFieldArrayReturn, "append" | "remove">>
  /** Singular que nomeia cada linha: "Máquina" gera "Valor, Máquina 1". */
  nomeLinha: string
  rotuloAdicionar?: string
  novaLinha?: () => object
  max?: number
  textoVazio?: string
  /** Subtotais já calculados pelo motor; a tabela nunca recalcula. */
  rodape?: readonly LinhaTotal[]
}

const ESTILO_CELULA = "border-b border-borda px-1 py-1 align-top focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco"

/**
 * Tabela de edição navegável por teclado (padrão grid do WAI-ARIA): setas movem entre células,
 * Enter ou F2 edita a célula, Enter ou Esc termina a edição e devolve o foco à célula.
 * Quando a própria tabela fica estreita, cada linha vira um bloco, e os campos entram na ordem natural do Tab.
 */
export function EditableTable({ nome, rotuloTabela, colunas, linhas, nomeLinha, rotuloAdicionar, novaLinha, max, textoVazio, rodape }: Props) {
  const salvarRascunho = useSalvarRascunho()
  const caixa = useRef<HTMLDivElement>(null)
  const [emBlocos, setEmBlocos] = useState(false)
  // Largura em que cada campo deixa de ter ao menos 96 px, sem contar "Remover".
  const limite = colunas.length > 3 ? 720 : colunas.length === 3 ? 560 : 420
  useEffect(() => {
    const el = caixa.current
    if (!el || typeof ResizeObserver === "undefined") return
    const observador = new ResizeObserver(() => setEmBlocos(el.clientWidth <= limite))
    observador.observe(el)
    return () => observador.disconnect()
  }, [limite])
  const leitura = useSomenteLeitura()
  const [ativaBruta, setAtiva] = useState("0-0")
  const { fields, append, remove } = linhas
  // Se a linha ativa foi removida, a última linha assume o ponto de entrada da grade.
  const [linhaAtiva, colunaAtiva] = ativaBruta.split("-").map(Number)
  const ativa = `${Math.min(linhaAtiva, Math.max(fields.length - 1, 0))}-${colunaAtiva}`
  const editavel = Boolean(append && remove && novaLinha)
  const totalColunas = colunas.length + (remove ? 1 : 0)
  const cheia = max !== undefined && fields.length >= max

  // A linha removida leva o foco junto. Ele vai à vizinha, e não ao "Remover" dela, para um Enter repetido não apagar outra.
  const linhaRemovida = useRef<number | null>(null)
  const botaoAdicionar = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (linhaRemovida.current === null) return
    const vizinha = Math.min(linhaRemovida.current, fields.length - 1)
    linhaRemovida.current = null
    const destino =
      vizinha < 0
        ? botaoAdicionar.current
        : (caixa.current?.querySelector<HTMLElement>(`[data-celula="${vizinha}-${colunas.length}"]`) ??
          caixa.current?.querySelectorAll<HTMLElement>("tbody tr")[vizinha])
    destino?.focus()
  }, [fields.length, colunas.length])

  const irPara = (tabela: HTMLElement, linha: number, coluna: number) => {
    const destino = tabela.querySelector<HTMLElement>(`[data-celula="${linha}-${coluna}"]`)
    destino?.focus()
  }

  const aoFocar = (e: React.FocusEvent<HTMLElement>) => {
    const celula = (e.target as HTMLElement).closest<HTMLElement>("[data-celula]")
    if (celula?.dataset.celula) setAtiva(celula.dataset.celula)
  }

  const aoTeclar = (e: KeyboardEvent<HTMLElement>) => {
    const alvo = e.target as HTMLElement
    const celula = alvo.closest<HTMLElement>("[data-celula]")
    if (!celula?.dataset.celula) return
    const [linha, coluna] = celula.dataset.celula.split("-").map(Number)
    const tabela = e.currentTarget
    const mover = (l: number, c: number) => {
      e.preventDefault()
      irPara(tabela, Math.min(Math.max(l, 0), fields.length - 1), Math.min(Math.max(c, 0), totalColunas - 1))
    }
    if (alvo.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ")) return // Ativam o botão (remover linha).
    if (alvo !== celula) {
      // Em edição: Enter e Esc devolvem o foco à célula; setas verticais seguem a coluna (exceto em listas, que usam as setas).
      if (e.key === "Enter" || e.key === "Escape") {
        e.preventDefault()
        celula.focus()
      }
      if (alvo.tagName !== "SELECT" && e.key === "ArrowUp") mover(linha - 1, coluna)
      if (alvo.tagName !== "SELECT" && e.key === "ArrowDown") mover(linha + 1, coluna)
      return
    }
    const acoes: Record<string, () => void> = {
      ArrowUp: () => mover(linha - 1, coluna),
      ArrowDown: () => mover(linha + 1, coluna),
      ArrowLeft: () => mover(linha, coluna - 1),
      ArrowRight: () => mover(linha, coluna + 1),
      Home: () => mover(linha, 0),
      End: () => mover(linha, totalColunas - 1),
      Enter: () => {
        e.preventDefault() // Sem isso, o mesmo Enter ativaria o botão que acabou de receber o foco e removeria a linha.
        editar(celula)
      },
      F2: () => editar(celula),
    }
    acoes[e.key]?.()
  }

  const editar = (celula: HTMLElement) => {
    const controle = celula.querySelector<HTMLElement>("input, select, button")
    controle?.focus()
    if (controle instanceof HTMLInputElement) controle.select()
  }

  const adicionar = () => {
    append?.(novaLinha?.() ?? {})
    salvarRascunho()
  }
  const remover = (linha: number) => {
    linhaRemovida.current = linha
    remove?.(linha)
    salvarRascunho()
  }

  const celulaDe = (coluna: ColunaTabela, linha: number): ReactNode => {
    const caminho = coluna.caminho?.(linha) ?? `${nome}.${linha}.${coluna.chave}`
    const rotulo = `${coluna.rotulo}, ${nomeLinha} ${linha + 1}`
    // Na grade, os controles ficam fora da ordem de Tab; a célula ativa é o único ponto de entrada.
    const tabIndex = emBlocos ? 0 : -1
    if (coluna.tipo === "leitura") return coluna.valor(linha)
    if (coluna.tipo === "personalizado") return coluna.celula(caminho, rotulo, tabIndex)
    if (coluna.tipo === "texto") return <CampoFormulario nome={caminho} rotulo={rotulo} rotuloOculto tabIndex={tabIndex} />
    if (coluna.tipo === "selecao") {
      return <CampoFormulario nome={caminho} rotulo={rotulo} tipo="selecao" opcoes={coluna.opcoes} semOpcaoVazia rotuloOculto tabIndex={tabIndex} />
    }
    return <CampoValor nome={caminho} rotulo={rotulo} tipo={coluna.tipo} rotuloOculto tabIndex={tabIndex} />
  }

  const propsCelula = (linha: number, coluna: number) =>
    emBlocos
      ? { role: "cell" }
      : { role: "gridcell", "data-celula": `${linha}-${coluna}`, tabIndex: ativa === `${linha}-${coluna}` ? 0 : -1 }

  return (
    <div ref={caixa} className="flex flex-col gap-3">
      {fields.length === 0 && textoVazio && <p className="rounded-lg border border-dashed border-borda p-4 text-sm text-texto-suave">{textoVazio}</p>}
      {fields.length > 0 && (
        // Os rótulos ocultos são absolutos: sem esta referência, podem alargar a página.
        <div className="relative">
          {/* Os papéis são explícitos porque, em bloco, o display muda e alguns navegadores deixam de anunciar a tabela. */}
          <table role={emBlocos ? "table" : "grid"} aria-label={rotuloTabela} className={cn("w-full border-separate border-spacing-0 text-sm", emBlocos && "block")}>
            <thead role="rowgroup" className={cn(emBlocos && "sr-only")}>
              <tr role="row">
                {colunas.map((c) => (
                  <th key={c.chave} scope="col" role="columnheader" className={cn(estiloCabecalho, "px-2 py-2", c.alinharDireita ?? c.tipo !== "texto" ? "text-right" : "text-left")}>
                    {c.rotulo}
                  </th>
                ))}
                {remove && (
                  <th scope="col" role="columnheader" className={cn(estiloCabecalho, "px-2 py-2")}>
                    <span className="sr-only">Ações</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody role="rowgroup" onKeyDown={emBlocos ? undefined : aoTeclar} onFocus={aoFocar} className={cn(emBlocos && "block")}>
              {fields.map((campo, linha) => (
                <tr key={campo.id} role="row" tabIndex={emBlocos ? -1 : undefined} className={cn(emBlocos && "grid gap-3 border-t border-borda/45 py-3 first:border-borda")}>
                  {colunas.map((coluna, c) => (
                    <td
                      key={coluna.chave}
                      {...propsCelula(linha, c)}
                      className={cn(
                        "tabular-nums",
                        emBlocos ? "block" : cn(ESTILO_CELULA, coluna.tipo === "leitura" ? "px-2 text-right whitespace-nowrap text-texto" : "min-w-24"),
                      )}
                    >
                      {/* Só visual: o nome completo, "Valor mensal, Custo 1", já está no campo. */}
                      {emBlocos && c === 0 && (
                        <span aria-hidden="true" className="mb-2 block font-semibold text-texto">
                          {`${nomeLinha} ${linha + 1}`}
                        </span>
                      )}
                      {emBlocos && (
                        <span aria-hidden="true" className={cn("font-medium text-texto", coluna.tipo === "leitura" ? "float-left" : "mb-1.5 block")}>
                          {coluna.rotulo}
                        </span>
                      )}
                      {emBlocos && coluna.tipo === "leitura" ? <span className="block text-right text-texto">{celulaDe(coluna, linha)}</span> : celulaDe(coluna, linha)}
                    </td>
                  ))}
                  {remove && (
                    <td
                      {...propsCelula(linha, colunas.length)}
                      className={emBlocos ? "block pt-3" : ESTILO_CELULA}
                    >
                      <Button type="button" variant="outline" size={emBlocos ? "default" : "icon"} className={emBlocos ? "h-11" : "size-11"} tabIndex={emBlocos ? 0 : -1} disabled={leitura} aria-label={`Remover ${nomeLinha} ${linha + 1}`} onClick={() => remover(linha)}>
                        <Trash size={18} aria-hidden />
                        {emBlocos && "Remover"}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editavel && rotuloAdicionar && (
        <div>
          <Button ref={botaoAdicionar} type="button" variant="outline" className="h-11" disabled={cheia || leitura} onClick={adicionar}>
            <Plus size={16} aria-hidden />
            {rotuloAdicionar}
          </Button>
        </div>
      )}
      {rodape && rodape.length > 0 && <TabelaTotais rotulo={`Totais de ${rotuloTabela}`} linhas={rodape} />}
    </div>
  )
}
