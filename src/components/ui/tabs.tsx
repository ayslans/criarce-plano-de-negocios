"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-4", className)} {...props} />
}

function TabsList({ className, ...props }: TabsPrimitive.List.Props) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("inline-flex w-fit flex-wrap items-center gap-1 rounded-full border border-borda bg-superficie p-1", className)}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      // Não é <button>: o <fieldset disabled> do texto só para leitura a desligaria, e trocar de aba é leitura.
      nativeButton={false}
      render={<div />}
      className={cn(
        "cursor-pointer select-none rounded-full px-4 py-1.5 text-sm font-semibold uppercase tracking-wide text-texto-suave outline-none",
        "transition-colors duration-150 ease-padrao motion-reduce:transition-none",
        "hover:text-texto focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 focus-visible:ring-offset-fundo",
        "data-[active]:bg-acao data-[active]:text-acao-texto",
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Panel>) {
  return <TabsPrimitive.Panel data-slot="tabs-content" className={cn("outline-none", className)} {...props} />
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
