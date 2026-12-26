"use client"

import type { ReactNode } from "react"
import { FormProvider, type FieldValues } from "react-hook-form"
import { AvaliacaoConsultor } from "@/components/shared/AvaliacaoConsultor"
import { DicaOrientacao } from "@/components/shared/BotaoOrientacao"
import { ProvedorLeitura, ProvedorRascunho } from "@/components/shared/contexto-rascunho"
import type { TelaFormulario as Tela } from "@/features/plano/useFormularioSecao"

type Props<V extends FieldValues> = {
  tela: Tela<V>
  titulo: string
  introducao: string
  /** Bloco avaliado pelo consultor; omitido nas telas sem avaliação. */
  blocoAvaliacao?: string
  children: ReactNode
}

/** Layout padrão (design 5.6): conteúdo, avaliação do consultor; as ações ficam no shell. */
export function TelaFormulario<V extends FieldValues>({ tela, titulo, introducao, blocoAvaliacao, children }: Props<V>) {
  const { form, salvarRascunho, somenteLeitura } = tela
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="titulo-destaque text-2xl text-texto sm:text-3xl">{titulo}</h1>
        <p className="text-texto-suave">{introducao}</p>
        <DicaOrientacao />
      </header>
      <FormProvider {...form}>
        <ProvedorRascunho value={salvarRascunho}>
          <ProvedorLeitura value={somenteLeitura}>
            <form noValidate onBlur={salvarRascunho} onSubmit={(e) => e.preventDefault()} className="flex min-w-0 flex-col gap-6">
              {children}
            </form>
          </ProvedorLeitura>
        </ProvedorRascunho>
      </FormProvider>
      {blocoAvaliacao && <AvaliacaoConsultor blocoId={blocoAvaliacao} />}
    </div>
  )
}
