"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { Button } from "@/components/ui/button"
import { nomesDocumento, type Parecer, type Situacao, type TipoDocumento } from "@/features/documentos/tipos"
import { guardarRascunho, lerRascunho, type ParecerEmEdicao } from "@/features/mentor/rascunhos"
import { RecusaError } from "@/lib/api"
import { hojeNoCeara } from "@/lib/formatters"

export type Avaliado = Pick<Parecer, "resultado" | "orientacao" | "prazo">

const semPrazo = ({ resultado, prazo }: ParecerEmEdicao) => resultado === "ajustes" && !prazo
const vencido = ({ resultado, prazo }: ParecerEmEdicao) => resultado === "ajustes" && prazo !== "" && prazo < hojeNoCeara()

// `when`: o prazo é conferido mesmo com outro campo em falta, para os erros aparecerem juntos.
const sempre = { path: ["prazo"], when: () => true }
const parecerSchema = z
  .object({
    resultado: z.enum(["aceito", "ajustes"], "Escolha o resultado."),
    orientacao: z.string().trim().min(1, "Escreva a orientação para a startup.").max(5000, "Use até 5.000 caracteres na orientação."),
    prazo: z.string(),
  })
  .refine((v) => !semPrazo(v), { ...sempre, message: "Informe o prazo dos ajustes." })
  .refine((v) => !vencido(v), { ...sempre, message: "Escolha uma data a partir de hoje." })

const OPCOES = [
  ["aceito", "Aceito"],
  ["ajustes", "Ajustes solicitados"],
] as const

type Props = {
  /** Identifica o documento da startup, para o texto por enviar voltar a ele. */
  chave: string
  tipo: TipoDocumento
  situacao: Situacao
  ultimo?: Parecer
  /** Termina com o parecer registrado, ou falha: `RecusaError` traz o texto para a tela. */
  registrar(avaliado: Avaliado): Promise<void>
  cancelar(): void
}

/** Avalia o que foi enviado. Fora da avaliação, só pede ajustes: corrige o último parecer ou reabre o documento aceito. */
export function FormularioAvaliacao({ chave, tipo, situacao, ultimo, registrar, cancelar }: Props) {
  const nome = nomesDocumento[tipo]
  const avaliando = situacao === "em-avaliacao"
  const corrigindo = situacao === "ajustes"
  const formulario = useForm<ParecerEmEdicao>({
    resolver: zodResolver(parecerSchema),
    // Só ao abrir: se a situação mudar com o texto já digitado, ele permanece.
    defaultValues: lerRascunho(chave) ?? {
      resultado: avaliando ? undefined : "ajustes",
      orientacao: corrigindo ? ultimo?.orientacao : "",
      prazo: (corrigindo && ultimo?.prazo) || "",
    },
  })
  const { control, formState, handleSubmit, register, setError, setValue, subscribe } = formulario
  const resultado = useWatch({ control, name: "resultado" })
  const envio = useMutation({
    mutationFn: ({ prazo, ...valores }: ParecerEmEdicao) => registrar({ ...valores, prazo: valores.resultado === "ajustes" ? prazo : null }),
    networkMode: "always",
    onSuccess: () => guardarRascunho(chave),
    onError: (erro) => {
      if (erro instanceof RecusaError && erro.campo) setError(erro.campo as keyof ParecerEmEdicao, { message: erro.message }, { shouldFocus: true })
    },
  })
  const erroDoResultado = formState.errors.resultado?.message
  const noCampo = envio.error instanceof RecusaError && envio.error.campo

  // O aceite deixa de valer se, durante a escrita, os ajustes foram pedidos em outro lugar.
  useEffect(() => {
    if (!avaliando) setValue("resultado", "ajustes")
  }, [avaliando, setValue])

  // Só o que a pessoa escreve: abrir o formulário não deixa nada por enviar.
  useEffect(
    () => subscribe({ formState: { values: true }, callback: ({ type, values }) => type === "change" && guardarRascunho(chave, { ...values }) }),
    [chave, subscribe],
  )

  // Aberto por um botão que sai da tela: o foco vem para cá.
  const titulo = useRef<HTMLHeadingElement>(null)
  const aberto = useRef(!avaliando)
  useEffect(() => {
    if (aberto.current) titulo.current?.focus()
  }, [])

  return (
    <FormProvider {...formulario}>
      <form
        id="avaliar"
        noValidate
        onSubmit={handleSubmit((valores) => envio.mutate(valores))}
        className="flex scroll-mt-4 flex-col items-start gap-4 rounded-card border border-borda bg-superficie p-5"
      >
        <h2 ref={titulo} tabIndex={-1} className="text-lg font-semibold outline-none">
          {avaliando ? `Avaliar ${nome}` : corrigindo ? `Corrigir parecer do ${nome}` : `Reabrir ${nome}`}
        </h2>
        {corrigindo && <p className="text-sm text-texto-suave">O aceite fica disponível depois do novo envio.</p>}
        {avaliando && (
          <fieldset aria-describedby={erroDoResultado && "resultado-erro"} className="flex flex-col">
            <legend className="text-sm font-medium">Resultado</legend>
            {OPCOES.map(([valor, rotulo]) => (
              <label key={valor} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="radio" value={valor} className="size-5 accent-acao" {...register("resultado")} />
                {rotulo}
              </label>
            ))}
            {erroDoResultado && (
              <p id="resultado-erro" role="alert" className="text-sm text-negativo">
                {erroDoResultado}
              </p>
            )}
          </fieldset>
        )}
        <div className="w-full">
          <CampoFormulario nome="orientacao" rotulo="Orientação para a startup" tipo="area" />
        </div>
        {resultado === "ajustes" && <CampoFormulario nome="prazo" rotulo="Prazo para os ajustes" tipo="data" />}
        {!avaliando && !corrigindo && (
          <p className="text-sm text-texto-suave">
            A edição volta a ficar aberta para a startup, e a fase deixa de constar como concluída até o novo aceite.
          </p>
        )}
        {!noCampo && <AvisoFalha erro={envio.error} acao="confirmar o parecer" />}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" className="min-h-11 aria-disabled:opacity-50" disabled={envio.isPending || envio.isSuccess} focusableWhenDisabled>
            {corrigindo ? "Enviar correção" : "Enviar parecer"}
          </Button>
          {!avaliando && (
            <Button variant="outline" className="min-h-11" onClick={cancelar}>
              Cancelar
            </Button>
          )}
        </div>
      </form>
    </FormProvider>
  )
}
