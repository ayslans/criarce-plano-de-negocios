"use client"

import { useEffect, useRef, type ComponentProps } from "react"
import { cn } from "@/lib/utils"

/** Recebe o foco ao abrir a tela e quando o texto muda, para o teclado e o leitor de tela acompanharem a troca. */
export function TituloTela({ children, className = "titulo-destaque text-2xl text-balance sm:text-3xl", ...props }: ComponentProps<"h1"> & { children: string }) {
  const titulo = useRef<HTMLHeadingElement>(null)

  useEffect(() => titulo.current?.focus({ preventScroll: true }), [children])

  return (
    <h1 {...props} ref={titulo} tabIndex={-1} className={cn(className, "outline-none")}>
      {children}
    </h1>
  )
}
