"use client"

import { ArrowRight } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { Button } from "@/components/ui/button"
import { CartaoEscolha } from "@/components/ui/cartao-escolha"
import { Personagem } from "@/components/ui/personagem"
import { useJornada } from "@/features/jornada/contexto"
import { TRILHAS } from "@/features/jornada/fases"
import { primeiroNome, type Trilha } from "@/features/jornada/tipos"

export function TelaTrilha() {
  const { jornada, equipe, salvar } = useJornada()
  const router = useRouter()
  // Sem conexão, o padrão do Query deixaria a gravação em espera, sem avisar.
  const gravacao = useMutation({ mutationFn: (trilha: Trilha) => salvar({ trilha }), networkMode: "always" })
  const semPerfil = !jornada

  useEffect(() => {
    if (semPerfil) router.replace("/jornada/boas-vindas")
  }, [semPerfil, router])

  if (!jornada) return null
  const { perfil, trilha } = jornada
  const escolher = (escolhida: Trilha) => gravacao.mutate(escolhida, { onSuccess: () => router.push("/jornada") })

  return (
    <>
      <BarraJornada variante="passo" passo={2} />
      <main className={`${CORPO_TELA} md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-10`}>
        <Personagem pose="apontando" coluna>
          {`${primeiroNome(perfil.nome)}, escolha o caminho que combina com o momento da sua startup. Você pode trocar depois, sem perder respostas.`}
        </Personagem>
        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <TituloTela>Em qual momento a sua startup está hoje?</TituloTela>
            {equipe && <p className="text-sm text-texto-suave">A trilha vale para toda a equipe.</p>}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-4">
            {(Object.keys(TRILHAS) as Trilha[]).map((opcao) => {
              const { nome, acao, ...escolha } = TRILHAS[opcao]
              return (
                <CartaoEscolha key={opcao} titulo={nome} atual={trilha === opcao} {...escolha}>
                  <div className="flex flex-col gap-3">
                    {gravacao.variables === opcao && <AvisoFalha erro={gravacao.error} />}
                    <Button
                      variant="outline"
                      className="min-h-11 w-full aria-disabled:opacity-50"
                      disabled={gravacao.isPending || gravacao.isSuccess}
                      focusableWhenDisabled
                      onClick={() => escolher(opcao)}
                    >
                      {acao}
                      <ArrowRight size={16} aria-hidden />
                    </Button>
                  </div>
                </CartaoEscolha>
              )
            })}
          </div>
        </section>
      </main>
    </>
  )
}
