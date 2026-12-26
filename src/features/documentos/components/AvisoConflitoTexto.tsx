"use client"

import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { Fragment } from "react"
import { buttonVariants } from "@/components/ui/button"
import { chaveDoTexto, manterMeuTexto, usarTextoSalvo, verTextoSalvo, voltarAoMeuTexto } from "@/features/documentos/salvar-textos"
import { SECOES, type SecaoDocumento, type TipoDeTexto } from "@/features/documentos/secoes"
import { motivoDaPausa } from "@/features/plano/cliente-planos"
import { EscolhaDeTexto, Quadro, TextoParaCopiar } from "@/features/plano/components/AvisoConflito"
import { cn } from "@/lib/utils"
import { esquecerTexto, porSalvar, secaoEmEdicao, type SecoesEmEdicao } from "@/stores/useTextosStore"

const DO_DOCUMENTO = {
  fora_da_equipe: "Você não participa mais desta equipe. O texto não foi gravado. Copie o que precisar antes de sair desta tela.",
  outro_documento: "Este documento mudou de lugar. O texto não foi gravado. Copie o que precisar antes de sair desta tela.",
}

const LinkDaSecao = ({ secao: { campo, titulo }, className }: { secao: SecaoDocumento; className?: string }) => (
  <a href={`#${campo}`} className={cn("-mx-2 inline-flex min-h-11 items-center px-2 underline underline-offset-4", className)}>
    {titulo}
  </a>
)

/** Uma escolha por seção que mudou. O que impede gravar o documento inteiro aparece uma vez só. */
export function AvisoConflitoTexto({ tipo, secoes }: { tipo: TipoDeTexto; secoes: SecoesEmEdicao }) {
  const queryClient = useQueryClient()
  const emConflito = SECOES[tipo].filter(({ campo }) => secoes[campo]?.conflito)
  if (emConflito.length === 0) return null

  const comMotivo = (motivo: string) => emConflito.some(({ campo }) => secoes[campo].conflito?.motivo === motivo)
  const doDocumento = (["fora_da_equipe", "outro_documento"] as const).find(comMotivo)
  // Fora da equipe não há texto a ler. Quem já via o outro ainda precisa voltar ao próprio, para copiá-lo.
  const escolhas = emConflito.filter(({ campo }) => {
    const { motivo, meu } = secoes[campo].conflito!
    return motivo === "secao_alterada" && (doDocumento !== "fora_da_equipe" || meu !== undefined)
  })
  // Até o texto enviado chegar, `atual` é o da pessoa, e `salvo`, o último que o servidor confirmou.
  const trechos = emConflito
    .filter(({ campo }) => motivoDaPausa(secoes[campo].conflito?.motivo))
    .map((secao) => {
      const { conflito, atual } = secoes[secao.campo]
      const meu = conflito?.meu ?? atual
      return { nome: secao.titulo, titulo: <LinkDaSecao secao={secao} className="font-semibold" />, linhas: meu.trim() ? [meu] : [] }
    })

  const esquecer = () => {
    queryClient.removeQueries({ queryKey: chaveDoTexto(tipo) })
    esquecerTexto(tipo)
  }
  const naoSalvas = SECOES[tipo].filter(({ campo }) => secoes[campo] && porSalvar(secoes[campo]))

  return (
    <div className="flex flex-col gap-3 print:hidden">
      {doDocumento && (
        <Quadro texto={DO_DOCUMENTO[doDocumento]}>
          <p>
            Texto não salvo em:{" "}
            {naoSalvas.map((secao, i) => (
              <Fragment key={secao.campo}>
                <LinkDaSecao secao={secao} />
                {i < naoSalvas.length - 1 ? ", " : "."}
              </Fragment>
            ))}
          </p>
          {/* onNavigate, e não onClick: abrir em outra aba mantém o texto nesta. */}
          <Link href="/planos" onNavigate={esquecer} className={buttonVariants({ variant: "outline", className: "min-h-11 self-start" })}>
            Ver meus documentos
          </Link>
        </Quadro>
      )}
      {trechos.length > 0 && <TextoParaCopiar trechos={trechos} />}
      {escolhas.map((secao) => {
        const { campo } = secao
        return (
          <EscolhaDeTexto
            key={campo}
            titulo={
              <p className="font-semibold">
                <LinkDaSecao secao={secao} className="-my-3" />
              </p>
            }
            vendoSalvo={secoes[campo].conflito?.meu !== undefined}
            ver={() => verTextoSalvo(queryClient, tipo, campo)}
            manter={() => manterMeuTexto(queryClient, tipo, campo)}
            emAberto={() => Boolean(secaoEmEdicao(tipo, campo)?.conflito)}
            usarSalvo={() => usarTextoSalvo(tipo, campo)}
            voltarAoMeu={() => voltarAoMeuTexto(tipo, campo)}
            aoResolver={() => document.getElementById(campo)?.querySelector("textarea")?.focus()}
          />
        )
      })}
    </div>
  )
}
