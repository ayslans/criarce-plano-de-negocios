"use client"

import { useEffect, useRef } from "react"

/** Recebe o foco ao abrir a tela e quando o texto muda, para o teclado e o leitor de tela acompanharem a troca. */
export function TituloTela({ children }: { children: string }) {
  const titulo = useRef<HTMLHeadingElement>(null)

  useEffect(() => titulo.current?.focus({ preventScroll: true }), [children])

  return (
    <h1 ref={titulo} tabIndex={-1} className="titulo-destaque text-2xl text-balance outline-none sm:text-3xl">
      {children}
    </h1>
  )
}
