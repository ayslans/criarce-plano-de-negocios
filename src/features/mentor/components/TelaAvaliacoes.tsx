"use client"

import { create } from "zustand"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { nomesDocumento } from "@/features/documentos/tipos"
import { ordenarAvaliacoes } from "@/features/mentor/avaliacoes"
import type { StartupDoMentor } from "@/features/mentor/cliente-mentor"
import { AcaoAvaliacao } from "@/features/mentor/components/AcaoAvaliacao"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"

/** Confirmação levada de "Avaliar" para a lista: a exportação estática não tem parâmetros no servidor. */
export const useAviso = create(() => ({ texto: "" }))

export function TelaAvaliacoes({ startups }: { startups: Omit<StartupDoMentor, "listaEnviadaEm">[] }) {
  const aviso = useAviso((s) => s.texto)
  const avaliacoes = ordenarAvaliacoes(startups)

  return (
    <>
      <BarraJornada variante="mentor" atual="avaliacoes" />
      <main className={CORPO_TELA}>
        <div className="flex flex-col gap-1">
          <TituloTela>Avaliações</TituloTela>
          <p className="text-sm text-texto-suave">Os documentos que aguardam o seu parecer vêm primeiro.</p>
        </div>
        {aviso && (
          <p role="status" className="rounded-card border border-link bg-superficie p-4">
            {aviso}
          </p>
        )}
        {!avaliacoes.some((a) => a.situacao === "em-avaliacao") && <p>Nenhum documento aguarda o seu parecer agora.</p>}
        <ul className="flex flex-col gap-4">
          {avaliacoes.map((avaliacao) => (
            <li key={`${avaliacao.startup}-${avaliacao.tipo}`} className="flex min-w-0 flex-col items-start gap-2 rounded-card border border-borda bg-superficie p-5">
              <div className="max-w-full">
                <h2 className="text-lg font-semibold">{nomesDocumento[avaliacao.tipo]}</h2>
                <p className="text-sm wrap-anywhere text-texto-suave">{avaliacao.nome}</p>
              </div>
              <EtiquetaSituacao situacao={avaliacao.situacao} />
              <AcaoAvaliacao avaliacao={avaliacao} />
            </li>
          ))}
        </ul>
      </main>
    </>
  )
}
