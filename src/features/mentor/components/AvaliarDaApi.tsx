"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { TextoEnviado } from "@/features/documentos/components/TextoEnviado"
import type { TipoDocumento } from "@/features/documentos/tipos"
import { lerDocumentoDoMentor, registrarParecer } from "@/features/mentor/cliente-mentor"
import type { Avaliado } from "@/features/mentor/components/FormularioAvaliacao"
import { PlanoEnviado } from "@/features/mentor/components/PlanoEnviado"
import { TelaAvaliar, VoltarAAvaliacoes } from "@/features/mentor/components/TelaAvaliar"
import { CHAVE_STARTUPS } from "@/features/mentor/startups"
import { novaChave, repetirConsulta } from "@/features/plano/cliente-planos"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"

export function AvaliarDaApi({ startup, tipo }: { startup: string; tipo: TipoDocumento }) {
  const queryClient = useQueryClient()
  // Lido a cada abertura e depois de uma recusa, e só então: o texto não pode mudar sob os olhos de quem avalia.
  const leitura = useLeitura(["documento-do-mentor", startup, tipo], () => lerDocumentoDoMentor(startup, tipo), repetirConsulta, {
    staleTime: 0,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  })
  const pedido = useRef<{ corpo: string; chave: string }>(undefined)
  const { data: documento, error } = leitura

  if (documento === null)
    return (
      <>
        <BarraJornada variante="mentor" />
        <main className={CORPO_TELA}>
          <p role="alert">Sua conta não tem acesso a esta startup.</p>
          <div>
            <VoltarAAvaliacoes />
          </div>
        </main>
      </>
    )
  if (!documento || error instanceof SessaoExpiradaError) return <EsperaDaLeitura leitura={leitura} variante="mentor" falha="Não foi possível carregar o documento." />

  const { envioId, pareceres, conteudo } = documento
  async function registrar(avaliado: Avaliado) {
    const dados = { ...avaliado, envioId, parecerVisto: pareceres.at(0)?.id ?? null }
    // A mesma chave até haver uma recusa definitiva: o parecer sem resposta pode ter sido registrado.
    const corpo = JSON.stringify(dados)
    const { chave } = (pedido.current = pedido.current?.corpo === corpo ? pedido.current : { corpo, chave: novaChave() })
    try {
      await registrarParecer(startup, tipo, dados, chave)
    } catch (erro) {
      if (!(erro instanceof RecusaError)) throw erro
      pedido.current = undefined
      if (!erro.campo) await leitura.refetch()
      throw erro
    }
    // A lista guardada mostraria a situação de antes.
    queryClient.removeQueries({ queryKey: CHAVE_STARTUPS })
  }

  return (
    <TelaAvaliar startup={startup} tipo={tipo} documento={documento} registrar={registrar}>
      {conteudo && ("secoes" in conteudo ? tipo !== "plano" && <TextoEnviado tipo={tipo} secoes={conteudo.secoes} /> : <PlanoEnviado plano={conteudo} />)}
    </TelaAvaliar>
  )
}
