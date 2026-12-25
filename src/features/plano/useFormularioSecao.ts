"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { hashKey } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"
import { useForm, type FieldValues, type Resolver, type UseFormReturn } from "react-hook-form"
import type { ZodType } from "zod"
import { useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { secaoSchemas } from "@/features/plano/schema"
import type { SecaoPlano } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"
import { useSalvarTela } from "@/stores/useSalvarTela"
import type { BusinessPlan } from "@/types/business-plan"

type Opcoes<S extends SecaoPlano, V extends FieldValues> = {
  secao: S
  /** Validação do "Salvar e continuar" quando mais estrita que a de persistência. */
  schemaFormulario?: ZodType<FieldValues, FieldValues>
  /** Para formulários cujo formato difere da seção (ex.: listas de texto em useFieldArray). */
  paraFormulario?: (dados: BusinessPlan[S]) => V
  paraSecao?: (valores: V) => unknown
}

// Identidade estável: funções novas a cada render refariam o registro do "Salvar e continuar".
const identidade = <T,>(valor: T) => valor

export type TelaFormulario<V extends FieldValues> = {
  form: UseFormReturn<V>
  /** Grava na store o que já é válido para a seção; chamado ao sair de um campo. */
  salvarRascunho: () => void
  /** O documento está em pausa, ou a tela mostra o texto salvo por outra pessoa, à espera da escolha: nada pode ser digitado. */
  somenteLeitura: boolean
}

/** O que a pessoa tinha neste formulário quando foi ver o texto salvo, se foi nesta mesma tela. */
const rascunhoGuardado = (secao: SecaoPlano) => {
  const conflito = usePlanStore.getState().conflitos[secao]
  const guardado = conflito?.meu === undefined ? conflito?.rascunho : undefined
  return guardado?.tela === window.location.pathname ? guardado.valores : undefined
}

/**
 * Padrão das telas de formulário: defaultValues vindos da store, rascunho gravado ao sair
 * de um campo e "Salvar e continuar" (shell) só avança se a validação passar.
 */
export function useFormularioSecao<S extends SecaoPlano, V extends FieldValues = BusinessPlan[S]>({
  secao,
  schemaFormulario = secaoSchemas[secao] as ZodType<FieldValues, FieldValues>,
  paraFormulario = identidade as unknown as (dados: BusinessPlan[S]) => V,
  paraSecao = identidade,
}: Opcoes<S, V>): TelaFormulario<V> {
  const atualizarSecao = usePlanStore((s) => s.atualizarSecao)
  const registrar = useSalvarTela((s) => s.registrar)
  const vendoSalvo = usePlanStore((s) => s.conflitos[secao]?.meu !== undefined)
  const pausado = useSomenteLeitura()
  const somenteLeitura = vendoSalvo || pausado
  const [guardado] = useState(() => rascunhoGuardado(secao))
  const [valoresIniciais] = useState(() => guardado ?? paraFormulario(usePlanStore.getState().plano![secao]))
  const form = useForm<V>({
    resolver: zodResolver(schemaFormulario) as Resolver<FieldValues> as Resolver<V>,
    defaultValues: valoresIniciais as never,
    mode: "onBlur",
  })

  const gravar = useCallback(
    (dados: unknown) => atualizarSecao(secao, dados as BusinessPlan[S]),
    [atualizarSecao, secao],
  )

  const salvarRascunho = useCallback(() => {
    const analise = secaoSchemas[secao].safeParse(paraSecao(form.getValues()))
    // Rascunho inválido nunca some em silêncio: a tela passa a mostrar "Não salvo" até o valor ser corrigido.
    const { plano, dirty, marcarRascunhoInvalido } = usePlanStore.getState()
    marcarRascunhoInvalido(!analise.success)
    if (!analise.success) return
    // Sem mudança não há o que gravar, e recarregar com o cursor no campo não pede confirmação. Seção pendente segue adiante: reagenda o envio.
    const semMudanca = !dirty.has(secao) && hashKey([analise.data]) === hashKey([plano?.[secao]])
    if (!semMudanca) gravar(analise.data)
  }, [form, secao, paraSecao, gravar])

  const salvarEContinuar = useCallback(async () => {
    let valido = false
    await form.handleSubmit((valores) => {
      const analise = secaoSchemas[secao].safeParse(paraSecao(valores))
      usePlanStore.getState().marcarRascunhoInvalido(!analise.success)
      if (!analise.success) return
      gravar(analise.data)
      valido = true
    })()
    return valido
  }, [form, secao, paraSecao, gravar])

  useEffect(() => {
    registrar(salvarEContinuar, { secao, lerValores: () => structuredClone(form.getValues()) })
    return () => registrar(null)
  }, [registrar, salvarEContinuar, secao, form])

  // De volta ao próprio texto: um valor inválido continua inválido, com o erro à vista.
  useEffect(() => {
    if (!guardado) return
    salvarRascunho()
    if (usePlanStore.getState().rascunhoInvalido) void form.trigger()
  }, [guardado, salvarRascunho, form])

  // Ao sair da tela o rascunho inválido é descartado; o aviso não deve ficar preso na próxima.
  useEffect(() => () => usePlanStore.getState().marcarRascunhoInvalido(false), [])

  return { form, salvarRascunho, somenteLeitura }
}
