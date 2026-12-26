"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { Button } from "@/components/ui/button"
import { CartaoFase } from "@/components/ui/cartao-fase"
import { Personagem } from "@/components/ui/personagem"
import { Selo } from "@/components/ui/selo"
import { nomesDocumento } from "@/features/documentos/tipos"
import { ProximoPasso } from "@/features/jornada/components/ProximoPasso"
import { useJornada } from "@/features/jornada/contexto"
import { FASES, TRILHAS } from "@/features/jornada/fases"
import { primeiroNome } from "@/features/jornada/tipos"

export function TelaMapa() {
  const { jornada, abrirFase, avanco, falhaDoAvanco } = useJornada()
  const perfil = jornada?.perfil
  const trilha = jornada?.trilha
  const router = useRouter()
  const passo = useRef<HTMLDivElement>(null)
  const tentou = useRef(false)

  useEffect(() => {
    if (!perfil) return router.replace("/jornada/boas-vindas")
    if (!trilha) router.replace("/jornada/trilha")
  }, [perfil, trilha, router])

  // A nova tentativa que dá certo retira o botão que tinha o foco.
  useEffect(() => {
    if (avanco && tentou.current && document.activeElement === document.body) passo.current?.focus()
  }, [avanco])

  if (!perfil || !trilha) return null

  const proximo = avanco?.proximo
  const selos = avanco?.fases.flatMap(({ selo }) => selo ?? []) ?? []
  const orientacao = proximo ? "O seu próximo passo está logo abaixo. As outras fases continuam abertas." : "Estas são as 11 fases até o DemoDay."

  function situacao(numero: number) {
    if (avanco?.fases[numero - 1].concluidaEm) return "concluida"
    return proximo?.fase === numero ? "proximo" : undefined
  }

  return (
    <>
      <BarraJornada variante="startup" atual="jornada" />
      <main className={CORPO_TELA}>
        <Personagem pose="frente">
          {`Olá, ${primeiroNome(perfil.nome)}! ${orientacao}`}
        </Personagem>
        <div className="flex flex-col gap-2">
          <TituloTela>Sua jornada</TituloTela>
          <p className="text-sm text-texto-suave">{`${perfil.startup}, na trilha ${TRILHAS[trilha].nome}. O avanço vem do parecer da mentoria e do registro da equipe do CriarCE.`}</p>
          <div className="flex flex-wrap gap-x-6">
            <Link href="/jornada/boas-vindas" className={ESTILO_LINK}>
              Editar perfil
            </Link>
            <Link href="/jornada/trilha" className={ESTILO_LINK}>
              Trocar trilha
            </Link>
            <Link href="/equipe" className={`${ESTILO_LINK} min-w-11`}>
              Equipe
            </Link>
          </div>
        </div>
        <div ref={passo} tabIndex={-1} className="empty:hidden">
          {!avanco && !falhaDoAvanco && (
            <p role="status" className="text-texto-suave">
              Carregando o seu avanço
            </p>
          )}
          {falhaDoAvanco && (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="text-negativo">Não foi possível carregar o seu avanço.</p>
              <Button
                variant="outline"
                className="min-h-11 aria-disabled:opacity-50"
                disabled={falhaDoAvanco.tentando}
                focusableWhenDisabled
                onClick={() => {
                  tentou.current = true
                  falhaDoAvanco.tentar()
                }}
              >
                Tentar novamente
              </Button>
            </div>
          )}
          {proximo && <ProximoPasso proximo={proximo} plano={abrirFase("capa")} />}
          {selos.length === FASES.length && <p className="rounded-card border border-borda bg-superficie p-5 font-semibold">Você concluiu as 11 fases da jornada.</p>}
        </div>
        <ol className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
          {FASES.map(({ titulo, resumo, verificacao, plano, documento }, i) => (
            <CartaoFase key={titulo} numero={i + 1} titulo={titulo} resumo={resumo} verificacao={verificacao} situacao={situacao(i + 1)}>
              {plano && (
                <Link {...abrirFase(plano.slug)} className={ESTILO_LINK}>
                  {plano.rotulo}
                </Link>
              )}
              {documento === "requisitos" && (
                <Link href="/documentos/requisitos" className={ESTILO_LINK}>
                  Abrir {nomesDocumento.requisitos}
                </Link>
              )}
            </CartaoFase>
          ))}
        </ol>
        {selos.length > 0 && (
          <section aria-labelledby="selos" className="flex flex-col gap-4 rounded-card border border-borda bg-superficie p-5">
            <h2 id="selos" className="text-lg font-semibold">
              Selos conquistados
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-4">
              {selos.map((selo) => (
                <li key={selo.nome}>
                  <Selo {...selo} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  )
}
