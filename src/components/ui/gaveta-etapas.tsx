"use client"

import { Dialog } from "@base-ui/react/dialog"
import { List, X } from "@phosphor-icons/react"
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { MenuEtapas, type EtapaMenu } from "@/components/ui/menu-etapas"

type Props = { etapas: readonly EtapaMenu[]; atual?: number; children: ReactNode }

/** "Abrir menu" e a gaveta das etapas. `children` é o controle de tema; quem monta a tela a esconde a partir de 1024 px. */
export function GavetaEtapas({ etapas, atual, children }: Props) {
  const [aberta, setAberta] = useState(false)
  return (
    <Dialog.Root open={aberta} onOpenChange={setAberta}>
      <Dialog.Trigger render={<Button variant="outline" size="icon" className="size-11 print:hidden" aria-label="Abrir menu" />}>
        <List size={20} aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-grafite/60 transition-opacity duration-300 ease-padrao data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col gap-4 overflow-y-auto border-r border-borda bg-superficie p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] transition-transform duration-300 ease-padrao data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full">
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-sm font-extrabold tracking-wide uppercase">Etapas do plano</Dialog.Title>
            <Dialog.Close render={<Button variant="outline" size="icon" className="size-11" aria-label="Fechar menu" />}>
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>
          <MenuEtapas etapas={etapas} atual={atual} aoNavegar={() => setAberta(false)} />
          <div className="mt-auto">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
