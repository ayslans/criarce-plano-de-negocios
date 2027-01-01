"use client"

import { usePathname } from "next/navigation"
import { useMemo, type ReactNode } from "react"
import { FormProvider, type FieldValues } from "react-hook-form"
import { DicaOrientacao } from "@/components/shared/BotaoOrientacao"
import { ProvedorDica, ProvedorLeitura, ProvedorRascunho } from "@/components/shared/contexto-rascunho"
import { useSemDeslocar } from "@/components/shared/useSemDeslocar"
import { useAssistente } from "@/features/assistente/components/DialogoAssistente"
import { dicaDaTela } from "@/features/plano/dicas"
import type { TelaFormulario as Tela } from "@/features/plano/useFormularioSecao"
import { analisarCaminho } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"

type Props<V extends FieldValues> = {
  tela: Tela<V>
  titulo: string
  introducao: string
  children: ReactNode
}

/** Layout padrão (design 5.6): título e conteúdo; as ações ficam no shell. */
export function TelaFormulario<V extends FieldValues>({ tela, titulo, introducao, children }: Props<V>) {
  const { form, salvarRascunho, somenteLeitura } = tela
  const { slug } = analisarCaminho(usePathname())
  // A store só recebe o texto quando a pessoa sai do campo: enquanto ela escreve, a dica fica onde está.
  const secao = useSemDeslocar(usePlanStore(({ plano }) => (plano && !somenteLeitura ? dicaDaTela(slug, plano) : null)))
  const comBloco = secao?.bloco !== undefined
  // Telas sem sugestão da IA não perguntam por ela.
  const comIa = useAssistente(comBloco) !== undefined && comBloco
  const dica = useMemo(() => secao && { orientacao: secao.orientacao, comIa }, [secao, comIa])
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="titulo-destaque text-2xl text-texto sm:text-3xl">{titulo}</h1>
        <p className="text-texto-suave">{introducao}</p>
        <DicaOrientacao />
      </header>
      <FormProvider {...form}>
        <ProvedorRascunho value={salvarRascunho}>
          <ProvedorLeitura value={somenteLeitura}>
            <form noValidate onBlur={salvarRascunho} onSubmit={(e) => e.preventDefault()} className="flex min-w-0 flex-col gap-6">
              <ProvedorDica value={dica}>{children}</ProvedorDica>
            </form>
          </ProvedorLeitura>
        </ProvedorRascunho>
      </FormProvider>
    </div>
  )
}
