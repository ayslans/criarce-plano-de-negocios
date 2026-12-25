"use client"

import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"

/** Avaliações no app com servidor, ainda sem documentos: os envios das startups chegam na entrega 3. */
export function AvaliacoesDoMentor() {
  return (
    <>
      <BarraJornada variante="mentor" atual="avaliacoes" />
      <main className={CORPO_TELA}>
        <TituloTela>Avaliações</TituloTela>
        <p>Nenhum documento aguarda o seu parecer agora.</p>
      </main>
    </>
  )
}
