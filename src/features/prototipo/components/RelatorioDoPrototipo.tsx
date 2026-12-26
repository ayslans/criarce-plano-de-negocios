"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { RelatorioDocumento } from "@/features/documentos/components/RelatorioDocumento"
import type { TipoDeTexto } from "@/features/documentos/secoes"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { nomeStartup } from "@/features/prototipo/startups"

export function RelatorioDoPrototipo({ tipo }: { tipo: TipoDeTexto }) {
  const { id, jornada } = useStartupAtual()
  const { situacao, respostas } = jornada.documentos[tipo]
  const router = useRouter()
  const semDocumento = situacao === "nao-iniciado"

  useEffect(() => {
    if (semDocumento) router.replace(`/documentos/${tipo}`)
  }, [semDocumento, router, tipo])

  // O navegador não guarda a data da última resposta.
  return semDocumento ? null : <RelatorioDocumento tipo={tipo} startup={nomeStartup(id, jornada)} atualizadoEm={null} secoes={respostas} />
}
