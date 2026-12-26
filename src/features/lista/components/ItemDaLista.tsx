"use client"

import { useRef, useState } from "react"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { estiloControle } from "@/components/shared/CampoFormulario"
import { Button } from "@/components/ui/button"
import { Ofertas } from "@/features/lista/components/Ofertas"
import type { Item } from "@/features/lista/tipos"
import { conferirItem, type ItemEmEdicao } from "@/stores/useListasStore"

type Campo = "item" | "quantidade" | "especificacoes" | "referencia"

const CAMPOS: [Campo, string][] = [
  ["item", "Item"],
  ["quantidade", "Quantidade"],
  ["especificacoes", "Especificações (opcional)"],
  ["referencia", "Link ou modelo (opcional)"],
]

export const idDoCampo = (item: string, campo: Campo = "item") => `${campo}-${item}`

type Props = {
  numero: number
  item: ItemEmEdicao
  /** Como está no servidor, com as ofertas. Ausente até a primeira gravação. */
  salvo?: Item
  soLeitura: boolean
  /** Mostra também os erros dos campos em que a pessoa ainda não esteve. */
  conferir: boolean
  exemplo?: boolean
  pesquisando: boolean
  falha?: Error
  mudar(mudanca: Partial<ItemEmEdicao>): void
  salvar(): void
  remover(): void
  /** Ausente sem a pesquisa no servidor. */
  pesquisar?(origem: HTMLElement): void
  /** Há outra pesquisa em andamento. */
  ocupada: boolean
}

export function ItemDaLista({ numero, item, salvo, soLeitura, conferir, exemplo, pesquisando, falha, mudar, salvar, remover, pesquisar, ocupada }: Props) {
  const [visitados, setVisitados] = useState<Campo[]>([])
  const titulo = useRef<HTMLHeadingElement>(null)
  const nome = item.item.trim()
  const erros = conferirItem(item).error?.issues ?? []
  const ofertas = salvo?.ofertas.filter(({ link }) => !item.retiradas.includes(link)) ?? []

  function sair(campo: Campo) {
    setVisitados((antes) => (antes.includes(campo) ? antes : [...antes, campo]))
    salvar()
  }

  function retirar(link: string) {
    mudar({ retiradas: [...item.retiradas, link] })
    salvar()
    // O botão sai com a oferta.
    titulo.current?.focus()
  }

  function situacao() {
    if (pesquisando) return "Pesquisando preços deste item. Isso pode levar até um minuto."
    if (falha) return undefined
    if (salvo?.pesquisadoEm) return salvo.ofertas.length === 0 && "Não encontramos preços para este item. Acrescente especificações ou um modelo e pesquise de novo."
    return item.ofertasSairam && "As ofertas saíram porque o item mudou. Pesquise de novo quando quiser."
  }

  return (
    <section aria-labelledby={`titulo-${item.id}`} className="flex min-w-0 flex-col gap-4 rounded-card border border-borda bg-superficie p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`titulo-${item.id}`} ref={titulo} tabIndex={-1} className="text-lg font-semibold outline-none">
          Item {numero}
        </h2>
        {!soLeitura && (
          <Button variant="outline" className="min-h-11" aria-label={`Remover o item ${numero}${nome && `: ${nome}`}`} onClick={remover}>
            Remover
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-4">
        {CAMPOS.map(([campo, rotulo]) => {
          const id = idDoCampo(item.id, campo)
          const erro = (conferir || visitados.includes(campo)) && erros.find(({ path }) => path[0] === campo)?.message
          return (
            <div key={campo} className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={id} className="text-sm font-medium">
                {rotulo}
              </label>
              <input
                id={id}
                type="text"
                inputMode={campo === "quantidade" ? "numeric" : undefined}
                autoComplete="off"
                value={item[campo]}
                readOnly={soLeitura}
                aria-invalid={Boolean(erro)}
                aria-describedby={erro ? `${id}-erro` : undefined}
                className={estiloControle}
                onChange={(evento) => mudar({ [campo]: evento.target.value })}
                onBlur={() => sair(campo)}
              />
              {erro && (
                <p id={`${id}-erro`} role="alert" className="text-sm text-negativo">
                  {erro}
                </p>
              )}
            </div>
          )
        })}
      </div>
      {salvo?.pesquisadoEm && ofertas.length > 0 && (
        <Ofertas item={nome} ofertas={ofertas} pesquisadoEm={salvo.pesquisadoEm} exemplo={exemplo} retirar={soLeitura ? undefined : ({ link }) => retirar(link)} />
      )}
      {/* Sempre na página, para o leitor de tela anunciar o que muda. */}
      <p role="status" className="empty:sr-only">
        {situacao()}
      </p>
      <AvisoFalha erro={falha ?? null} />
      {pesquisar && !soLeitura && (
        <Button
          variant="outline"
          className="min-h-11 self-start aria-disabled:opacity-50"
          aria-label={`${salvo?.pesquisadoEm ? "Pesquisar preços de novo" : "Pesquisar preços"}: ${nome || `item ${numero}`}`}
          disabled={ocupada}
          focusableWhenDisabled
          onClick={(evento) => pesquisar(evento.currentTarget)}
        >
          {salvo?.pesquisadoEm ? "Pesquisar de novo" : "Pesquisar preços"}
        </Button>
      )}
    </section>
  )
}
