"use client"

import { useEffect, useMemo } from "react"
import { SemAcesso } from "@/features/lista/components/MontarListaDaApi"
import { TelaMontarLista } from "@/features/lista/components/TelaMontarLista"
import { salvarLista } from "@/features/lista/salvar-lista"
import { listaDoPrototipo } from "@/features/prototipo/lista"
import { usePrototipo } from "@/features/prototipo/store"
import type { StartupId } from "@/features/prototipo/tipos"
import { receberLista, useListasStore } from "@/stores/useListasStore"

/** Nada sai do navegador: a pesquisa mostra ofertas de exemplo e não pede autorização. */
const PESQUISA = { autorizada: true, autorizar: async () => {} }

export function MontarListaDoPrototipo({ startup }: { startup: StartupId }) {
  const acompanha = usePrototipo((s) => Boolean(s.equipes[startup]?.mentoria))
  const servico = useMemo(() => listaDoPrototipo(startup), [startup])
  const lista = useListasStore((s) => s.listas[startup])

  useEffect(() => {
    if (!acompanha) return
    void servico.ler().then((lida) => lida && receberLista(startup, servico, lida))
    return () => void salvarLista(startup).catch(() => undefined)
  }, [acompanha, startup, servico])

  if (!acompanha) return <SemAcesso />
  return lista ? <TelaMontarLista startup={startup} lista={lista} pesquisa={PESQUISA} exemplo /> : null
}
