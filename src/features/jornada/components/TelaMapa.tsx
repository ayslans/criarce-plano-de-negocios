"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { CartaoFase } from "@/components/ui/cartao-fase"
import { Personagem } from "@/components/ui/personagem"
import { useJornada } from "@/features/jornada/contexto"
import { FASES, TRILHAS } from "@/features/jornada/fases"
import { primeiroNome } from "@/features/jornada/tipos"
import { modoDemo } from "@/features/plano/cliente-planos"

export function TelaMapa() {
  const { jornada, abrirFase } = useJornada()
  const perfil = jornada?.perfil
  const trilha = jornada?.trilha
  const router = useRouter()

  useEffect(() => {
    if (!perfil) return router.replace("/jornada/boas-vindas")
    if (!trilha) router.replace("/jornada/trilha")
  }, [perfil, trilha, router])

  if (!perfil || !trilha) return null

  return (
    <>
      <BarraJornada variante="startup" atual="jornada" />
      <main className={CORPO_TELA}>
        <Personagem pose="frente">
          {`Olá, ${primeiroNome(perfil.nome)}! Estas são as 11 fases até o DemoDay. Um bom começo é contar quem são os seus clientes, na parte de Mercado do seu plano.`}
        </Personagem>
        <div className="flex flex-col gap-2">
          <TituloTela>Sua jornada</TituloTela>
          <p className="text-sm text-texto-suave">{`${perfil.startup}, na trilha ${TRILHAS[trilha].nome}. O avanço de cada fase é avaliado pela equipe do CriarCE.`}</p>
          <div className="flex flex-wrap gap-x-6">
            <Link href="/jornada/boas-vindas" className={ESTILO_LINK}>
              Editar perfil
            </Link>
            <Link href="/jornada/trilha" className={ESTILO_LINK}>
              Trocar trilha
            </Link>
            {!modoDemo && (
              <Link href="/equipe" className={ESTILO_LINK}>
                Equipe
              </Link>
            )}
          </div>
        </div>
        <ol className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
          {FASES.map(({ plano, ...fase }, i) => (
            <CartaoFase key={fase.titulo} numero={i + 1} {...fase}>
              {plano && (
                <Link {...abrirFase(plano.slug)} className={ESTILO_LINK}>
                  {plano.rotulo}
                </Link>
              )}
            </CartaoFase>
          ))}
        </ol>
      </main>
    </>
  )
}
