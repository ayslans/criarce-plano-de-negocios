"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { z } from "zod"
import { CampoFormulario, type CampoDef } from "@/components/shared/CampoFormulario"
import { Button } from "@/components/ui/button"
import { Personagem } from "@/components/ui/personagem"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/features/prototipo/components/BarraJornada"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { TituloTela } from "@/features/prototipo/components/TituloTela"
import { salvarPerfil } from "@/features/prototipo/store"
import { primeiroNome, type Perfil } from "@/features/prototipo/tipos"

const obrigatorio = (maximo: number, falta: string) => z.string().trim().min(1, falta).max(maximo, `Use até ${maximo} caracteres.`)

const perfilSchema = z.object({
  nome: obrigatorio(120, "Informe o nome."),
  startup: obrigatorio(120, "Informe o nome da startup."),
  papel: obrigatorio(80, "Informe o seu papel na startup."),
  cidade: obrigatorio(80, "Informe a cidade."),
  telefone: z
    .string()
    .trim()
    .refine((t) => t === "" || (/^[\d\s()-]+$/.test(t) && /^\d{10,11}$/.test(t.replace(/\D/g, ""))), "Informe o telefone com DDD, com 10 ou 11 dígitos."),
  maiorDeIdade: z.boolean().refine(Boolean, "Confirme que você tem 18 anos ou mais."),
})

const VAZIO: Perfil = { nome: "", startup: "", papel: "", cidade: "", telefone: "", maiorDeIdade: false }

const CAMPOS: readonly CampoDef[] = [
  { nome: "nome", rotulo: "Nome" },
  { nome: "startup", rotulo: "Nome da startup" },
  { nome: "papel", rotulo: "Seu papel na startup" },
  { nome: "cidade", rotulo: "Cidade" },
  { nome: "telefone", rotulo: "Telefone", ajuda: "Opcional, com DDD.", tipo: "telefone" },
]

export function TelaBoasVindas() {
  const { id, jornada } = useStartupAtual()
  const router = useRouter()
  const formulario = useForm<Perfil>({ resolver: zodResolver(perfilSchema), defaultValues: jornada.perfil ?? VAZIO })
  // Muda ao sair do campo: a cada letra, o leitor de tela repetiria a fala inteira.
  const [nome, setNome] = useState(primeiroNome(jornada.perfil?.nome ?? ""))

  function continuar(perfil: Perfil) {
    salvarPerfil(id, perfil)
    router.push("/jornada/trilha")
  }

  return (
    <>
      <BarraJornada variante="passo" passo={1} />
      <main className={`${CORPO_TELA} md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-10`}>
        <Personagem pose="acenando" tamanho="inteiro" coluna>
          {nome
            ? `Prazer, ${nome}! Agora me conte um pouco sobre a sua startup.`
            : "Boas-vindas à Jornada Hard! Sou o Ivo e vou acompanhar você da ideia ao DemoDay. Para começar, como podemos chamar você?"}
        </Personagem>
        <FormProvider {...formulario}>
          <form
            noValidate
            onBlur={() => setNome(primeiroNome(formulario.getValues("nome")))}
            onSubmit={formulario.handleSubmit(continuar)}
            className="flex flex-col gap-6"
          >
            <div className="flex flex-col gap-2">
              <TituloTela>Vamos nos conhecer</TituloTela>
              <p className="text-sm text-texto-suave">Usamos estes dados para identificar você e sua startup na jornada. Você pode alterá-los quando quiser.</p>
            </div>
            <div className="grid items-end gap-4 sm:grid-cols-2">
              {CAMPOS.map((campo) => (
                <CampoFormulario key={campo.nome} {...campo} />
              ))}
            </div>
            <CampoFormulario nome="maiorDeIdade" rotulo="Tenho 18 anos ou mais" tipo="confirmacao" />
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" className="min-h-11">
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
