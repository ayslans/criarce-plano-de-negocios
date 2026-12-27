"use client"

import { useRouter } from "next/navigation"
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react"
import type { TipoConta } from "@/features/conta/cliente-conta"
import { ContaInativa } from "@/features/conta/GuardaConta"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { usePrototipo } from "@/features/prototipo/store"
import type { StartupId } from "@/features/prototipo/tipos"

const Startup = createContext<StartupId | null>(null)
const semAssinatura = () => () => {}

/** Só mostra o conteúdo no navegador e com o papel certo: o HTML exportado sai vazio. */
export function GuardaPrototipo({ papel, children }: { papel: TipoConta; children: ReactNode }) {
  const noNavegador = useSyncExternalStore(semAssinatura, () => true, () => false)
  const sessao = usePrototipo((s) => s.sessao)
  const mentoraAtiva = usePrototipo((s) => s.mentoraAtiva)
  const autorizado = noNavegador && USUARIOS.find((u) => u.id === sessao)?.papel === papel
  const router = useRouter()

  useEffect(() => {
    if (noNavegador && !autorizado) router.replace("/entrar")
  }, [noNavegador, autorizado, router])

  if (!autorizado) return null
  if (papel === "mentor" && !mentoraAtiva) return <ContaInativa />
  return <Startup value={papel === "startup" ? (sessao as StartupId) : null}>{children}</Startup>
}

export function useStartupAtual() {
  const id = useContext(Startup)
  if (!id) throw new Error("useStartupAtual só vale dentro de GuardaPrototipo com papel startup")
  return {
    id,
    jornada: usePrototipo((s) => s.startups[id]),
    equipe: usePrototipo((s) => s.equipes[id]),
    conclusoes: usePrototipo((s) => s.conclusoes[id]),
  }
}
