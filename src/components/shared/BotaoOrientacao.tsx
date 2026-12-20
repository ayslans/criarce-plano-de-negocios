"use client"

import { Popover } from "@base-ui/react/popover"
import { Info, X } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"

export type ItemOrientacao = { campo: string; como: string; exemplo?: string }
export type Orientacao = { finalidade: string; itens: readonly ItemOrientacao[]; leitura?: true }

/** Botão (i) que abre o painel de orientação da seção; fica fora do h2 para não mudar o nome do título. */
export function BotaoOrientacao({ titulo, orientacao }: { titulo: string; orientacao: Orientacao }) {
  const rotulo = `${orientacao.leitura ? "Como ler" : "Como preencher"}: ${titulo}`
  return (
    <Popover.Root>
      <Popover.Trigger render={<Button type="button" variant="ghost" size="icon" className="size-11 -my-2 shrink-0 print:hidden" aria-label={rotulo} />}>
        <Info size={20} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={16} className="z-50 print:hidden">
          <Popover.Popup className="max-h-[min(32rem,var(--available-height))] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-[var(--raio-card)] border border-borda bg-superficie-elevada px-4 pb-4 shadow-xl">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-2 bg-superficie-elevada pb-2 pt-4">
              <Popover.Title className="font-heading text-base font-semibold text-texto">{titulo}</Popover.Title>
              <Popover.Close render={<Button type="button" variant="outline" size="icon" className="size-11 shrink-0" aria-label="Fechar" />}>
                <X size={20} aria-hidden />
              </Popover.Close>
            </div>
            <Popover.Description className="text-sm text-texto">{orientacao.finalidade}</Popover.Description>
            <dl className="mt-3 flex flex-col gap-3 text-sm">
              {orientacao.itens.map(({ campo, como, exemplo }) => (
                <div key={campo}>
                  <dt className="font-semibold text-texto">{campo}</dt>
                  <dd className="text-texto">{como}</dd>
                  {exemplo && <dd className="text-texto-suave">{`Exemplo: ${exemplo}`}</dd>}
                </div>
              ))}
            </dl>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
