"use client"

import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TelaDocumentos } from "@/features/documentos/components/TelaDocumentos"
import { CartaoDaLista } from "@/features/lista/components/CartaoDaLista"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { documentosPara, enderecos } from "@/features/prototipo/startups"
import { usePrototipo } from "@/features/prototipo/store"

export function DocumentosDoPrototipo() {
  const { id, jornada } = useStartupAtual()
  const enviadaEm = usePrototipo((s) => s.listas[id].envios.at(0)?.enviadaEm ?? null)
  // Quem vem direto das boas-vindas ainda não tem perfil.
  const nome = jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome
  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={CORPO_TELA}>
        <TelaDocumentos
          nome={nome}
          documentos={documentosPara(jornada).map((documento) => ({ ...documento, ...enderecos(id, documento.tipo) }))}
          outros={<CartaoDaLista enviadaEm={enviadaEm} />}
        />
      </main>
    </>
  )
}
