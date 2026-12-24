"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowLeft } from "@phosphor-icons/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { Button } from "@/components/ui/button"
import { lerPlanoLocal } from "@/features/plano/cliente-planos"
import { Relatorio } from "@/features/plano/components/Relatorio"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/features/prototipo/components/BarraJornada"
import { Historico } from "@/features/prototipo/components/CartaoParecer"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { nomeStartup, useAviso } from "@/features/prototipo/components/TelaAvaliacoes"
import { TituloTela } from "@/features/prototipo/components/TituloTela"
import { hojeMais } from "@/features/prototipo/dados-iniciais"
import { SECOES } from "@/features/prototipo/secoes-documentos"
import { registrarParecer, usePrototipo } from "@/features/prototipo/store"
import { editavel, nomesDocumento, planoDaStartup, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"
import { armazenamentoLocal } from "@/lib/armazenamento"
import { cn } from "@/lib/utils"

type Valores = { resultado: "aceito" | "ajustes"; orientacao: string; prazo: string }

const semPrazo = ({ resultado, prazo }: Valores) => resultado === "ajustes" && !prazo
const vencido = ({ resultado, prazo }: Valores) => resultado === "ajustes" && prazo !== "" && prazo < hojeMais(0)

// `when`: o prazo é conferido mesmo com outro campo em falta, para os erros aparecerem juntos.
const sempre = { path: ["prazo"], when: () => true }
const parecerSchema = z
  .object({
    resultado: z.enum(["aceito", "ajustes"], "Escolha o resultado."),
    orientacao: z.string().trim().min(1, "Escreva a orientação para a startup."),
    prazo: z.string(),
  })
  .refine((v) => !semPrazo(v), { ...sempre, message: "Informe o prazo dos ajustes." })
  .refine((v) => !vencido(v), { ...sempre, message: "Escolha uma data a partir de hoje." })

function FormularioParecer({ startup, tipo }: { startup: StartupId; tipo: TipoDocumento }) {
  const router = useRouter()
  const formulario = useForm<Valores>({ resolver: zodResolver(parecerSchema), defaultValues: { orientacao: "", prazo: "" } })
  const resultado = useWatch({ control: formulario.control, name: "resultado" })
  const erro = formulario.formState.errors.resultado?.message

  function registrar(valores: Valores) {
    registrarParecer(startup, tipo, valores)
    useAviso.setState({ texto: `Parecer enviado: ${nomesDocumento[tipo]}.` })
    router.push("/mentor")
  }

  return (
    <FormProvider {...formulario}>
      <form id="avaliar" noValidate onSubmit={formulario.handleSubmit(registrar)} className="flex scroll-mt-4 flex-col items-start gap-4 rounded-card border border-borda bg-superficie p-5">
        <h2 className="text-lg font-semibold">Avaliar {nomesDocumento[tipo]}</h2>
        <fieldset aria-describedby={erro && "resultado-erro"} className="flex flex-col">
          <legend className="text-sm font-medium">Resultado</legend>
          {(
            [
              ["aceito", "Aceito"],
              ["ajustes", "Ajustes solicitados"],
            ] as const
          ).map(([valor, rotulo]) => (
            <label key={valor} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="radio" value={valor} className="size-5 accent-acao" {...formulario.register("resultado")} />
              {rotulo}
            </label>
          ))}
          {erro && (
            <p id="resultado-erro" role="alert" className="text-sm text-negativo">
              {erro}
            </p>
          )}
        </fieldset>
        <div className="w-full">
          <CampoFormulario nome="orientacao" rotulo="Orientação para a startup" tipo="area" />
        </div>
        {resultado === "ajustes" && <CampoFormulario nome="prazo" rotulo="Prazo para os ajustes" tipo="data" />}
        <Button type="submit" className="min-h-11">
          Enviar parecer
        </Button>
      </form>
    </FormProvider>
  )
}

function Conteudo({ startup, tipo }: { startup: StartupId; tipo: TipoDocumento }) {
  const respostas = usePrototipo((s) => s.startups[startup].documentos[tipo].respostas)
  if (tipo === "plano") {
    const plano = lerPlanoLocal(armazenamentoLocal(), planoDaStartup[startup])
    // O bloco segura a largura: como item direto da grade, o relatório tomaria a da maior tabela.
    // O corte vale para a tabela oculta dos gráficos, que não encolhe.
    return (
      plano && (
        <div className="relative min-w-0 overflow-x-clip print:overflow-x-visible">
          <Relatorio leitura={plano} />
        </div>
      )
    )
  }
  return (
    <dl className="flex flex-col gap-4 rounded-card border border-borda p-5">
      {SECOES[tipo].map(({ campo, titulo }) => (
        <div key={campo}>
          <dt className="font-semibold">{titulo}</dt>
          <dd className="break-words whitespace-pre-line">{respostas[campo]}</dd>
        </div>
      ))}
    </dl>
  )
}

export function TelaAvaliar({ startup, tipo }: { startup: StartupId; tipo: TipoDocumento }) {
  const jornada = usePrototipo((s) => s.startups[startup])
  const { situacao, enviadoEm, pareceres } = jornada.documentos[tipo]
  const avaliando = situacao === "em-avaliacao"
  // A confirmação anterior vale até a próxima avaliação ser aberta.
  useEffect(() => useAviso.setState({ texto: "" }), [])

  return (
    <>
      <BarraJornada variante="mentor" atual="avaliacoes" />
      {/* minmax(0): as tabelas do relatório rolam por dentro, sem alargar a página. */}
      <main className={`${CORPO_TELA} grid-cols-[minmax(0,1fr)]`}>
        <div className="flex flex-col items-start gap-2 print:hidden">
          <Link href="/mentor" className={`${ESTILO_LINK} gap-2`}>
            <ArrowLeft size={16} aria-hidden />
            Avaliações
          </Link>
          <TituloTela>{nomesDocumento[tipo]}</TituloTela>
          <p className="text-texto-suave">{nomeStartup(startup, jornada)}</p>
          {enviadoEm && <EtiquetaSituacao situacao={situacao} />}
          {avaliando && (
            <a href="#avaliar" className={`${ESTILO_LINK} lg:hidden`}>
              Ir para a avaliação
            </a>
          )}
        </div>
        {!enviadoEm && <p>Este documento ainda não foi enviado para avaliação.</p>}
        {/* O parecer fica ao lado de um documento longo. Sem nada a avaliar, o histórico vem antes do conteúdo. */}
        <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6", avaliando && "lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start print:block")}>
          {avaliando && <Conteudo startup={startup} tipo={tipo} />}
          <div className={cn("flex flex-col gap-6 print:hidden", avaliando && "lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto")}>
            {avaliando && <FormularioParecer startup={startup} tipo={tipo} />}
            {pareceres.length > 0 && (
              <Historico titulo="Histórico de pareceres" pareceres={pareceres}>
                {editavel(situacao) && <p className="text-sm text-texto-suave">O conteúdo volta a aparecer quando a startup enviar o documento de novo.</p>}
              </Historico>
            )}
          </div>
          {/* Fora da avaliação e do aceite, a startup está editando: o mentor vê só os pareceres. */}
          {situacao === "aceito" && <Conteudo startup={startup} tipo={tipo} />}
        </div>
      </main>
    </>
  )
}
