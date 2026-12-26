import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"

const SOLTAR = ["pointerup", "pointercancel"] as const

/**
 * Para um valor que decide onde um bloco aparece. A troca espera o clique em andamento, que cairia fora do botão,
 * e a página rola junto: o elemento clicado, ou o que está em foco, fica no mesmo lugar da janela.
 */
export function useSemDeslocar<T>(valor: T): T {
  const [exibido, setExibido] = useState(valor)
  const pressionado = useRef<Element>(null)

  useEffect(() => {
    const apertar = ({ target }: PointerEvent) => void (pressionado.current = target instanceof Element ? target : null)
    const soltar = () => void (pressionado.current = null)
    document.addEventListener("pointerdown", apertar, true)
    SOLTAR.forEach((evento) => document.addEventListener(evento, soltar, true))
    return () => {
      document.removeEventListener("pointerdown", apertar, true)
      SOLTAR.forEach((evento) => document.removeEventListener(evento, soltar, true))
    }
  }, [])

  useEffect(() => {
    if (Object.is(valor, exibido)) return
    const clicado = pressionado.current
    let espera: ReturnType<typeof setTimeout> | undefined
    const trocar = () => {
      const referencia = clicado ?? document.activeElement
      const antes = referencia?.getBoundingClientRect().top ?? 0
      flushSync(() => setExibido(valor))
      const desvio = (referencia?.getBoundingClientRect().top ?? 0) - antes
      if (desvio !== 0) window.scrollBy({ top: desvio, behavior: "instant" })
    }
    // O clique vem depois de soltar, na mesma tarefa.
    const agendar = () => void (espera = setTimeout(trocar))
    if (clicado) SOLTAR.forEach((evento) => document.addEventListener(evento, agendar))
    else agendar()
    return () => {
      clearTimeout(espera)
      SOLTAR.forEach((evento) => document.removeEventListener(evento, agendar))
    }
  }, [valor, exibido])

  return exibido
}
