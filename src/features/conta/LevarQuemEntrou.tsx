"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { DESTINOS, lerConta } from "@/features/conta/cliente-conta"
import { useLeitura } from "@/features/conta/leitura"

/** Na entrada, leva quem já tem sessão à própria área. Sem sessão ou em falha, a tela fica. */
export function LevarQuemEntrou() {
  const conta = useLeitura(["conta"], lerConta).data
  const router = useRouter()

  useEffect(() => {
    if (conta) router.replace(DESTINOS[conta.tipo])
  }, [conta, router])

  return null
}
