"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { TelaListaCompras } from "@/features/lista/components/TelaListaCompras"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { usePrototipo } from "@/features/prototipo/store"

export function ListaDoPrototipo() {
  const router = useRouter()
  const { id } = useStartupAtual()
  const [ultimo, ...anteriores] = usePrototipo((s) => s.listas[id].envios)
  const semEnvio = !ultimo

  useEffect(() => {
    if (semEnvio) router.replace("/planos")
  }, [semEnvio, router])

  return ultimo ? <TelaListaCompras envios={[ultimo, ...anteriores]} exemplo /> : null
}
