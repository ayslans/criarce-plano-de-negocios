"use client"

import { Dialog } from "@base-ui/react/dialog"
import { List, X } from "@phosphor-icons/react"
import { useState } from "react"
import { MenuEtapas } from "@/components/layout/Sidebar"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { Button } from "@/components/ui/button"

type Props = { planId: string; slug: string; progresso: Record<number, number> }

/** Gaveta lateral abaixo de 1024 px, com as etapas e o alternador de tema. */
export function MenuMovel({ planId, slug, progresso }: Props) {
  const [aberto, setAberto] = useState(false)
  return (
    <Dialog.Root open={aberto} onOpenChange={setAberto}>
      <Dialog.Trigger render={<Button variant="outline" size="icon" className="size-11 lg:hidden print:hidden" aria-label="Abrir menu" />}>
        <List size={20} aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 ease-padrao data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col gap-4 overflow-y-auto bg-superficie p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl transition-transform duration-300 ease-padrao data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-sm font-extrabold uppercase tracking-wide">Etapas do plano</Dialog.Title>
            <Dialog.Close render={<Button variant="outline" size="icon" className="size-11" aria-label="Fechar menu" />}>
              <X size={20} aria-hidden />
            </Dialog.Close>
          </div>
          {planId && <MenuEtapas planId={planId} slug={slug} progresso={progresso} aoNavegar={() => setAberto(false)} />}
          <div className="mt-auto">
            <ThemeToggle />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
