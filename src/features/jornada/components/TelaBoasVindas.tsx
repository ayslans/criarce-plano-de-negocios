"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowRight } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { CampoFormulario, type CampoDef } from "@/components/shared/CampoFormulario"
import { Button } from "@/components/ui/button"
import { Personagem } from "@/components/ui/personagem"
import { useJornada } from "@/features/jornada/contexto"
import { perfilSchema } from "@/features/jornada/schema"
import { primeiroNome, type Perfil } from "@/features/jornada/tipos"

const VAZIO: Perfil = { nome: "", startup: "", papel: "", cidade: "", telefone: "", maiorDeIdade: false }

const CAMPOS: readonly CampoDef[] = [
  { nome: "nome", rotulo: "Nome" },
  { nome: "startup", rotulo: "Nome da startup" },
  { nome: "papel", rotulo: "Seu papel na startup" },
  { nome: "cidade", rotulo: "Cidade" },
  { nome: "telefone", rotulo: "Telefone", ajuda: "Opcional, com DDD.", tipo: "telefone" },
]

// O que é da equipe, e não de cada pessoa.
const DA_EQUIPE = ["startup", "cidade"]

export function TelaBoasVindas() {
  const { jornada, nomeSugerido, equipe, salvar } = useJornada()
  const router = useRouter()
  const equipeComTrilha = Boolean(equipe?.trilha)
  const inicial = { ...VAZIO, nome: nomeSugerido ?? "", startup: equipe?.startup ?? "", cidade: equipe?.cidade ?? "" }
  const formulario = useForm<Perfil>({ resolver: zodResolver(perfilSchema), defaultValues: jornada?.perfil ?? inicial })
  // Muda ao sair do campo: a cada letra, o leitor de tela repetiria a fala inteira.
  const [nome, setNome] = useState(primeiroNome(jornada?.perfil.nome ?? ""))

  // Sem conexão, o padrão do Query deixaria a gravação em espera, sem avisar.
  const gravacao = useMutation({ mutationFn: salvar, networkMode: "always" })
  const { defaultValues } = formulario.formState
  function continuar(perfil: Perfil) {
    // A jornada pode ter mudado com o formulário aberto. Compara o perfil já sem espaços nas pontas, o que `dirtyFields` não faz.
    const alterados: Partial<Perfil> = Object.fromEntries(Object.entries(perfil).filter(([campo, valor]) => valor !== defaultValues?.[campo as keyof Perfil]))
    gravacao.mutate({ perfil, alterados }, { onSuccess: () => router.push(equipeComTrilha ? "/jornada" : "/jornada/trilha") })
  }

  return (
    <>
      <BarraJornada variante="passo" passo={equipeComTrilha ? undefined : 1} />
      <main className={`${CORPO_TELA} md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-10`}>
        <Personagem pose="acenando" tamanho="inteiro" coluna>
          {nome
            ? `Prazer, ${nome}! Agora me conte um pouco sobre a sua startup.`
            : "Boas-vindas à Jornada Hard! Sou o Ivo e vou acompanhar você da ideia ao DemoDay. Para começar, como podemos chamar você?"}
        </Personagem>
        <FormProvider {...formulario}>
          <form
            noValidate
            onBlur={({ target }) => target.name === "nome" && setNome(primeiroNome(formulario.getValues("nome")))}
            onSubmit={formulario.handleSubmit(continuar)}
            className="flex flex-col gap-6"
          >
            <div className="flex flex-col gap-2">
              <TituloTela>Vamos nos conhecer</TituloTela>
              <p className="text-sm text-texto-suave">Usamos estes dados para identificar você e sua startup na jornada. Você pode alterá-los quando quiser.</p>
            </div>
            <div className="grid items-end gap-4 sm:grid-cols-2">
              {CAMPOS.map((campo) => (
                <CampoFormulario key={campo.nome} {...campo} ajuda={equipe && DA_EQUIPE.includes(campo.nome) ? "Vale para toda a equipe." : campo.ajuda} />
              ))}
            </div>
            <CampoFormulario nome="maiorDeIdade" rotulo="Tenho 18 anos ou mais" tipo="confirmacao" />
            <AvisoFalha erro={gravacao.error} />
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" className="min-h-11 aria-disabled:opacity-50" disabled={gravacao.isPending || gravacao.isSuccess} focusableWhenDisabled>
                Continuar
                <ArrowRight size={16} aria-hidden />
              </Button>
              <Link href="/planos" className={ESTILO_LINK}>
                Ver meus documentos
              </Link>
            </div>
          </form>
        </FormProvider>
      </main>
    </>
  )
}
