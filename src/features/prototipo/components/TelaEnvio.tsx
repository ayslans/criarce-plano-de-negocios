"use client"

import { ArrowRight, Check } from "@phosphor-icons/react"
import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useState } from "react"
import { ESTILO_LINK } from "@/components/layout/BarraJornada"
import { Button, buttonVariants } from "@/components/ui/button"
import { primeiroNome } from "@/features/jornada/tipos"
import { lerPlanoLocal } from "@/features/plano/cliente-planos"
import { salvarPendentes } from "@/features/plano/hooks"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { TelaGuiada } from "@/features/prototipo/components/TelaGuiada"
import { NENHUM_EMAIL } from "@/features/prototipo/convites"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { oQueFalta } from "@/features/prototipo/secoes-documentos"
import { enviar } from "@/features/prototipo/store"
import { editavel, planoDaStartup, type TipoDocumento } from "@/features/prototipo/tipos"
import { armazenamentoLocal } from "@/lib/armazenamento"
import { usePlanStore } from "@/stores/usePlanStore"

const DEPOIS = [
  "Helena Prado recebe o documento para avaliar.",
  "A edição fica pausada durante a avaliação.",
  `Na versão final, você recebe um e-mail quando o parecer chegar. ${NENHUM_EMAIL}`,
]

const lista = new Intl.ListFormat("pt-BR")

export function TelaEnvio({ tipo }: { tipo: TipoDocumento }) {
  const { id, jornada } = useStartupAtual()
  const queryClient = useQueryClient()
  const [falhou, setFalhou] = useState(false)
  const planoId = planoDaStartup[id]
  // O plano aberto nesta aba é o mais novo; sem ele, vale o que está gravado.
  const aberto = usePlanStore((s) => (s.plano?.id === planoId ? s.plano : null))
  const { situacao } = jornada.documentos[tipo]
  const nome = primeiroNome(jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome)
  const documento = tipo === "plano" ? `/planos/${planoId}/capa` : `/documentos/${tipo}`
  const meusDocumentos = (
    <Link href="/planos" className={buttonVariants({ className: "min-h-11" })}>
      Ver meus documentos
    </Link>
  )

  if (situacao === "em-avaliacao")
    return (
      <TelaGuiada
        tipo={tipo}
        titulo="Documento em avaliação"
        pose="frente"
        fala="Documento enviado! Enquanto a avaliação acontece, você pode seguir em outro documento."
      >
        {meusDocumentos}
      </TelaGuiada>
    )
  if (!editavel(situacao))
    return (
      <TelaGuiada tipo={tipo} titulo="Documento aceito" pose="frente" fala="Este documento foi aceito e fica só para leitura.">
        {meusDocumentos}
      </TelaGuiada>
    )

  const faltas = oQueFalta(id, tipo, jornada, tipo === "plano" ? (aberto ?? lerPlanoLocal(armazenamentoLocal(), planoId)) : null)
  if (faltas.length > 0)
    return (
      <TelaGuiada tipo={tipo} titulo="Falta pouco para enviar" pose="frente" fala={`${nome}, antes de enviar, complete: ${lista.format(faltas.map((f) => f.nome))}.`}>
        <ul className="flex flex-col">
          {faltas.map(({ nome, href }) => (
            <li key={href + nome}>
              <Link href={href} className={ESTILO_LINK}>
                {nome}
              </Link>
            </li>
          ))}
        </ul>
        <Link href={documento} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
          Continuar editando
        </Link>
      </TelaGuiada>
    )

  async function confirmar() {
    try {
      // A edição pendente é gravada antes de o documento travar.
      await salvarPendentes(queryClient)
      enviar(id, tipo)
    } catch {
      setFalhou(true)
    }
  }

  return (
    <TelaGuiada
      tipo={tipo}
      titulo="Enviar para avaliação?"
      pose="frente"
      fala={`Você respondeu a todas as seções, ${nome}. Agora é a vez da mentora Helena conhecer o seu trabalho.`}
    >
      <div className="flex flex-col gap-3 rounded-card border border-borda bg-superficie p-5">
        <h2 className="text-lg font-semibold">O que acontece depois</h2>
        <ul className="flex flex-col gap-2">
          {DEPOIS.map((item) => (
            <li key={item} className="flex gap-2">
              <Check size={16} aria-hidden className="mt-1 shrink-0 text-link" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
      {falhou && (
        <p role="alert" className="text-sm text-negativo">
          Não foi possível salvar as últimas alterações, por isso o documento não foi enviado. Volte ao documento, confira os campos e tente de novo.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-11" onClick={confirmar}>
          Enviar ao mentor
          <ArrowRight size={16} aria-hidden />
        </Button>
        <Link href={documento} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
          Continuar editando
        </Link>
      </div>
    </TelaGuiada>
  )
}
