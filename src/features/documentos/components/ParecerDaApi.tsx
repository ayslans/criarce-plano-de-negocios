"use client"

import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { lerPareceres } from "@/features/documentos/cliente-documentos"
import { TelaParecer } from "@/features/documentos/components/TelaParecer"
import { enderecosDoTexto } from "@/features/documentos/secoes"
import { CHAVE_DOCUMENTOS, useDocumentos } from "@/features/documentos/situacao"
import type { TipoDocumento } from "@/features/documentos/tipos"
import { useAvanco } from "@/features/jornada/avanco"
import { FASES } from "@/features/jornada/fases"
import { useNome } from "@/features/jornada/nome"
import { repetirConsulta } from "@/features/plano/cliente-planos"

const FALHA = "Não foi possível carregar o parecer."

export function ParecerDaApi({ tipo }: { tipo: TipoDocumento }) {
  const documentos = useDocumentos()
  const pareceres = useLeitura([...CHAVE_DOCUMENTOS, tipo, "pareceres"], () => lerPareceres(tipo), repetirConsulta, {
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
  })
  const { nome, lendo } = useNome()
  const documento = documentos.data?.documentos.find((lido) => lido.tipo === tipo)
  // O aceite do Levantamento Técnico não conclui fase.
  const fase = FASES.findIndex((lida) => lida.documento === tipo)
  const avanco = useAvanco(documento?.situacao === "aceito" && fase >= 0)

  if (!documento) return <EsperaDaLeitura leitura={documentos} variante="startup" falha={FALHA} />
  if (!pareceres.data || lendo) return <EsperaDaLeitura leitura={pareceres} variante="startup" falha={FALHA} />

  // Com um parecer, há sempre o plano que foi enviado.
  const plano = `/planos/${documento.planoId}`
  const enderecos = tipo === "plano" ? { editar: `${plano}/capa`, ler: `${plano}/relatorio` } : enderecosDoTexto(tipo)
  const selo = avanco.data?.fases[fase]?.selo
  return <TelaParecer tipo={tipo} nome={nome} situacao={documento.situacao} pareceres={pareceres.data} selo={selo} {...enderecos} />
}
