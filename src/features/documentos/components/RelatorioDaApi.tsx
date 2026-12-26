"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { lerTexto } from "@/features/documentos/cliente-textos"
import { FaltaSalvar } from "@/features/documentos/components/FaltaSalvar"
import { RelatorioDocumento } from "@/features/documentos/components/RelatorioDocumento"
import { salvarTextos } from "@/features/documentos/salvar-textos"
import type { TipoDeTexto } from "@/features/documentos/secoes"
import { useDocumentos, useSituacaoDoTexto } from "@/features/documentos/situacao"
import { editavel } from "@/features/documentos/tipos"
import { lerJornada } from "@/features/jornada/cliente-jornada"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { SessaoExpiradaError } from "@/lib/api"
import { textosPorSalvar, useTextosStore } from "@/stores/useTextosStore"

export function RelatorioDaApi({ tipo }: { tipo: TipoDeTexto }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const documentos = useDocumentos()
  const documento = useSituacaoDoTexto(tipo)
  const travado = documento !== undefined && !editavel(documento.situacao)
  const jornada = useLeitura(["jornada"], lerJornada)
  const falta = () => textosPorSalvar().some((texto) => texto.tipo === tipo)
  // O papel leva o que está no servidor: o que falta gravar nesta aba vai antes da leitura. Na pausa, vale o texto enviado.
  const leitura = useLeitura(
    ["relatorio", tipo, travado],
    async () => {
      if (!travado) await salvarTextos(queryClient, { tipo })
      return lerTexto(tipo)
    },
    // O texto que não pôde ser salvo pede uma ação da pessoa.
    (falhas, erro) => (travado || !falta()) && repetirConsulta(falhas, erro),
    { enabled: !documentos.isPending, staleTime: 0, gcTime: 0, refetchOnReconnect: false },
  )
  const porSalvar = useTextosStore((s) => textosPorSalvar(s).some((texto) => texto.tipo === tipo))
  const semDocumento = leitura.data?.versao === null

  useEffect(() => {
    if (semDocumento) router.replace(`/documentos/${tipo}`)
  }, [semDocumento, router, tipo])

  if (leitura.error && !(leitura.error instanceof SessaoExpiradaError) && porSalvar && !travado)
    return <FaltaSalvar texto="O PDF usa o texto salvo. Resolva o que falta e volte para gerar." leitura={leitura} />
  if (!leitura.data || jornada.isPending) return <EsperaDaLeitura leitura={leitura} variante="startup" carregando="Carregando documento" falha="Não foi possível abrir este documento." />
  if (semDocumento) return null

  const { atualizadoEm, secoes } = leitura.data
  return <RelatorioDocumento tipo={tipo} startup={jornada.data?.jornada?.perfil?.startup ?? null} atualizadoEm={atualizadoEm} secoes={secoes} />
}
