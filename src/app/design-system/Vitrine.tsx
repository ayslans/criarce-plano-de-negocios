"use client"

import { ArrowRight } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { Button } from "@/components/ui/button"
import { CartaoEscolha } from "@/components/ui/cartao-escolha"
import { CartaoFase } from "@/components/ui/cartao-fase"
import { Etiqueta } from "@/components/ui/etiqueta"
import { Passos } from "@/components/ui/passos"
import { Personagem } from "@/components/ui/personagem"
import { Selo } from "@/components/ui/selo"
import { FASES, TRILHAS } from "@/features/jornada/fases"
import { SELOS } from "@/features/jornada/selos"
import type { Trilha } from "@/features/jornada/tipos"

const CORES = [
  "grafite", "azul-logo", "vermelho-logo", "fundo", "superficie", "superficie-elevada", "borda", "texto", "texto-suave", "acao", "acao-texto",
  "acao-hover", "acao-hover-texto", "link", "foco", "positivo", "negativo", "alerta", "serie-receita", "verde-ceara", "marinho",
]

const TIPOS = [
  { nome: "text-5xl", estilo: "titulo-destaque text-5xl", exemplo: "Seu plano que impulsiona o Ceará" },
  { nome: "text-3xl", estilo: "titulo-destaque text-3xl", exemplo: "Em qual momento a sua startup está hoje?" },
  { nome: "text-2xl", estilo: "text-2xl font-bold", exemplo: "Boas-vindas à Jornada Hard" },
  { nome: "text-lg", estilo: "text-lg font-semibold", exemplo: "Prova de Conceito" },
  { nome: "text-base", estilo: "text-base", exemplo: "Vou acompanhar você da ideia ao DemoDay." },
  { nome: "text-sm", estilo: "text-sm", exemplo: "Você pode trocar de trilha depois." },
  { nome: "text-xs", estilo: "text-xs font-semibold", exemplo: "Com verificação" },
]

const FALAS = [
  { pose: "acenando", fala: "Boas-vindas à Jornada Hard!" },
  { pose: "frente", fala: "Prazer, Marina! Este é o mapa da sua jornada." },
  { pose: "apontando", fala: "Escolha o caminho que combina com a Horta Viva." },
  { pose: "pensando", fala: "Ficou em dúvida? Comece pelo problema do cliente." },
  { pose: "aprovando", fala: "Documento aceito. Parabéns!" },
] as const

const TONS = { neutro: "Neutro", info: "Info", marca: "Marca", alerta: "Alerta", aceito: "Aceito" }

const GRADE = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-4"

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="titulo-destaque text-2xl">{titulo}</h2>
      {children}
    </section>
  )
}

export function Vitrine() {
  const formulario = useForm({ defaultValues: { telefone: "(88) 99999-0000", maiorDeIdade: true } })

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="titulo-destaque text-2xl sm:text-3xl">Design system</h1>
          <p className="text-sm text-texto-suave">As peças da Jornada Hard, com exemplos fictícios.</p>
        </div>
        <ThemeToggle className="size-11 shrink-0" />
      </header>

      <Secao titulo="Cores">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {CORES.map((cor) => (
            <li key={cor} className="flex flex-col gap-2 text-sm">
              <span aria-hidden className="h-14 rounded-card border border-borda" style={{ background: `var(--${cor})` }} />
              {cor}
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Tipos de texto">
        <ul className="flex flex-col gap-4">
          {TIPOS.map(({ nome, estilo, exemplo }) => (
            <li key={nome} className="flex flex-col gap-1">
              <span className="text-sm text-texto-suave">{nome}</span>
              <span className={estilo}>{exemplo}</span>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Personagem">
        <div className="grid gap-6 lg:grid-cols-2">
          {FALAS.map(({ pose, fala }) => (
            <div key={pose} className="flex flex-col gap-2">
              <span className="text-sm text-texto-suave">{pose}</span>
              <Personagem pose={pose}>{fala}</Personagem>
            </div>
          ))}
        </div>
      </Secao>

      <Secao titulo="Cartão de escolha">
        <div className={GRADE}>
          {(Object.keys(TRILHAS) as Trilha[]).map((trilha) => {
            const { nome, acao, ...escolha } = TRILHAS[trilha]
            return (
              <CartaoEscolha key={trilha} titulo={nome} atual={trilha === "ideacao"} {...escolha}>
                <Button variant="outline" className="min-h-11 w-full">
                  {acao}
                  <ArrowRight size={16} aria-hidden />
                </Button>
              </CartaoEscolha>
            )
          })}
        </div>
      </Secao>

      <Secao titulo="Passos">
        <Passos atual={1} total={2} />
      </Secao>

      <Secao titulo="Etiquetas">
        <div className="flex flex-wrap gap-3">
          {(Object.keys(TONS) as (keyof typeof TONS)[]).map((tom) => (
            <Etiqueta key={tom} tom={tom}>
              {TONS[tom]}
            </Etiqueta>
          ))}
        </div>
      </Secao>

      <Secao titulo="Cartão de fase">
        <ol className={GRADE}>
          {([[1, "concluida"], [2, "proximo"], [6]] as const).map(([numero, situacao]) => {
            const { titulo, resumo, verificacao } = FASES[numero - 1]
            return <CartaoFase key={numero} numero={numero} titulo={titulo} resumo={resumo} verificacao={verificacao} situacao={situacao} />
          })}
        </ol>
      </Secao>

      <Secao titulo="Selo">
        <Selo {...SELOS[0]} />
      </Secao>

      <Secao titulo="Campos">
        <FormProvider {...formulario}>
          <div className="flex max-w-sm flex-col gap-4">
            <CampoFormulario nome="telefone" rotulo="Telefone" ajuda="Opcional, com DDD." tipo="telefone" />
            <CampoFormulario nome="maiorDeIdade" rotulo="Tenho 18 anos ou mais" tipo="confirmacao" />
          </div>
        </FormProvider>
      </Secao>
    </main>
  )
}
