"use client"

import { useRouter } from "next/navigation"
import { useEffect, type ReactNode } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { DESTINOS, lerConta, type TipoConta } from "@/features/conta/cliente-conta"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"

export const ContaInativa = () => (
  <>
    <BarraJornada variante="inativa" />
    <main className={CORPO_TELA}>
      <TituloTela>Esta conta não está ativa.</TituloTela>
    </main>
  </>
)

/** Leva cada tipo de conta à própria área. Quem autoriza é a API; aqui só se escolhe a tela. */
export function GuardaConta({ tipo, children }: { tipo: TipoConta; children: ReactNode }) {
  const leitura = useLeitura(["conta"], lerConta)
  const conta = leitura.data
  const destino = conta?.ativo && conta.tipo !== tipo ? DESTINOS[conta.tipo] : undefined
  const router = useRouter()

  useEffect(() => {
    if (destino) router.replace(destino)
  }, [destino, router])

  if (destino) return null
  if (conta && !conta.ativo) return <ContaInativa />
  // A startup não espera: com o login desativado (404) ou em falha, a tela segue, e a API decide cada pedido.
  if (conta || tipo === "startup") return children
  return <EsperaDaLeitura leitura={leitura} variante={tipo} falha="Não foi possível carregar sua conta." />
}
