import { useEffect } from "react"
import { manterToken } from "@/lib/api"

/**
 * Envia o que falta ao abrir e ao sair da tela, ao ocultar ou fechar a aba, e de novo ao voltar a ela.
 * `enviar` precisa ser estável. A falha fica na situação do salvamento.
 */
export function useEnvioAoSair(enviar: (keepalive: boolean) => Promise<void>) {
  // Token sempre válido: ao fechar a aba, só sai o que não espera por outro pedido.
  useEffect(() => manterToken(), [])
  useEffect(() => {
    const tentar = (keepalive: boolean) => void enviar(keepalive).catch(() => undefined)
    // A confirmação ao fechar é de `Providers`.
    const aoFechar = () => tentar(true)
    const aoTrocarDeAba = () => tentar(document.visibilityState === "hidden")
    const aoReconectar = () => tentar(false)
    tentar(false)
    window.addEventListener("beforeunload", aoFechar)
    window.addEventListener("online", aoReconectar)
    document.addEventListener("visibilitychange", aoTrocarDeAba)
    return () => {
      window.removeEventListener("beforeunload", aoFechar)
      window.removeEventListener("online", aoReconectar)
      document.removeEventListener("visibilitychange", aoTrocarDeAba)
      tentar(false)
    }
  }, [enviar])
}
