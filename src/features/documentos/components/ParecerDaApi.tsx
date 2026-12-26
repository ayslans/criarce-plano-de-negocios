"use client"

import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { lerPareceres } from "@/features/documentos/cliente-documentos"
import { TelaParecer } from "@/features/documentos/components/TelaParecer"
import { CHAVE_DOCUMENTOS, useDocumentos } from "@/features/documentos/situacao"
import { useAvanco } from "@/features/jornada/avanco"
import { FASES } from "@/features/jornada/fases"
import { useNome } from "@/features/jornada/nome"
import { repetirConsulta } from "@/features/plano/cliente-planos"

const FALHA = "Não foi possível carregar o parecer."

export function ParecerDaApi() {
  const documentos = useDocumentos()
  const pareceres = useLeitura([...CHAVE_DOCUMENTOS, "plano", "pareceres"], () => lerPareceres("plano"), repetirConsulta, {
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
  })
  const { nome, lendo } = useNome()
  const documento = documentos.data?.documentos.find(({ tipo }) => tipo === "plano")
  const avanco = useAvanco(documento?.situacao === "aceito")

  if (!documento) return <EsperaDaLeitura leitura={documentos} variante="startup" falha={FALHA} />
  if (!pareceres.data || lendo) return <EsperaDaLeitura leitura={pareceres} variante="startup" falha={FALHA} />

  // Com um parecer, há sempre o plano que foi enviado.
  const base = `/planos/${documento.planoId}`
  const selo = avanco.data?.fases[FASES.findIndex((fase) => fase.documento === "plano")].selo
  return <TelaParecer tipo="plano" nome={nome} situacao={documento.situacao} pareceres={pareceres.data} editar={`${base}/capa`} ler={`${base}/relatorio`} selo={selo} />
}
