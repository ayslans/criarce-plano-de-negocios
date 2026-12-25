"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider } from "next-themes"
import { useEffect, useState, type ReactNode } from "react"
import { criarQueryClient } from "@/lib/query-client"
import { planoPorSalvar, usePlanStore } from "@/stores/usePlanStore"

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(criarQueryClient)

  const porSalvar = usePlanStore((s) => planoPorSalvar(s) !== undefined)

  // Em qualquer tela: o texto por salvar vive só na memória desta aba, mesmo com o plano fechado.
  // Só enquanto há texto: em alguns navegadores, a escuta impede guardar a página para o Voltar.
  useEffect(() => {
    if (!porSalvar) return
    const antesDeFechar = (evento: BeforeUnloadEvent) => {
      // De novo na store: "Sair sem salvar" descarta e navega antes de o React retirar a escuta.
      if (planoPorSalvar(usePlanStore.getState())) evento.preventDefault()
    }
    window.addEventListener("beforeunload", antesDeFechar)
    return () => window.removeEventListener("beforeunload", antesDeFechar)
  }, [porSalvar])

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  )
}
