"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider } from "next-themes"
import { useEffect, useState, type ReactNode } from "react"
import { criarQueryClient } from "@/lib/query-client"
import { planoPorSalvar, usePlanStore } from "@/stores/usePlanStore"

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(criarQueryClient)

  // Em qualquer tela: o texto por salvar vive só na memória desta aba, mesmo com o plano fechado.
  useEffect(() => {
    const antesDeFechar = (evento: BeforeUnloadEvent) => {
      if (planoPorSalvar(usePlanStore.getState())) evento.preventDefault()
    }
    window.addEventListener("beforeunload", antesDeFechar)
    return () => window.removeEventListener("beforeunload", antesDeFechar)
  }, [])

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  )
}
