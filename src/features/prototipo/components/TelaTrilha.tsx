"use client"

import { ArrowRight } from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { CartaoEscolha } from "@/components/ui/cartao-escolha"
import { Personagem } from "@/components/ui/personagem"
import { TRILHAS } from "@/features/prototipo/fases"
import { BarraJornada, CORPO_TELA } from "@/features/prototipo/components/BarraJornada"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { TituloTela } from "@/features/prototipo/components/TituloTela"
import { escolherTrilha } from "@/features/prototipo/store"
import { primeiroNome, type Trilha } from "@/features/prototipo/tipos"

export function TelaTrilha() {
  const { id, jornada } = useStartupAtual()
  const { perfil, trilha } = jornada
  const router = useRouter()

  useEffect(() => {
    if (!perfil) router.replace("/jornada/boas-vindas")
  }, [perfil, router])

  if (!perfil) return null

  function escolher(escolhida: Trilha) {
    escolherTrilha(id, escolhida)
    router.push("/jornada")
  }

  return (
    <>
      <BarraJornada variante="passo" passo={2} />
      <main className={`${CORPO_TELA} md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-10`}>
        <Personagem pose="apontando" coluna>
          {`${primeiroNome(perfil.nome)}, escolha o caminho que combina com o momento da sua startup. Você pode trocar depois, sem perder respostas.`}
        </Personagem>
        <section className="flex flex-col gap-6">
          <TituloTela>Em qual momento a sua startup está hoje?</TituloTela>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-4">
            {(Object.keys(TRILHAS) as Trilha[]).map((opcao) => {
              const { nome, acao, ...escolha } = TRILHAS[opcao]
              return (
                <CartaoEscolha key={opcao} titulo={nome} atual={trilha === opcao} {...escolha}>
                  <Button variant="outline" className="min-h-11 w-full" onClick={() => escolher(opcao)}>
                    {acao}
                    <ArrowRight size={16} aria-hidden />
                  </Button>
                </CartaoEscolha>
              )
            })}
          </div>
        </section>
      </main>
    </>
  )
}
