"use client"

import { Cloud, CloudArrowUp, CloudCheck, WarningCircle } from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

type Props = { estado: "salvo" | "salvando" | "erro" | "pendente"; salvoEm?: Date }

const decorrido = (segundos: number) =>
  segundos < 60 ? `${segundos}s` : segundos < 3600 ? `${Math.floor(segundos / 60)} min` : `${Math.floor(segundos / 3600)} h`

export function SaveStatus({ estado, salvoEm }: Props) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (estado !== "salvo") return
    const id = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [estado])

  const segundos = salvoEm ? Math.max(0, Math.floor((agora - salvoEm.getTime()) / 1000)) : 0
  const itens = {
    salvo: { Icone: CloudCheck, texto: salvoEm ? `Salvo há ${decorrido(segundos)}` : "Salvo", cor: "text-positivo" },
    salvando: { Icone: CloudArrowUp, texto: "Salvando", cor: "text-texto-suave" },
    pendente: { Icone: Cloud, texto: "Alterações pendentes", cor: "text-texto-suave" },
    erro: { Icone: WarningCircle, texto: "Não salvo", cor: "text-negativo" },
  }
  const { Icone, texto, cor } = itens[estado]

  return (
    <p role="status" className={cn("inline-flex items-center gap-1.5 text-sm tabular-nums", cor)}>
      <Icone size={18} weight="duotone" aria-hidden />
      <span>{texto}</span>
    </p>
  )
}
