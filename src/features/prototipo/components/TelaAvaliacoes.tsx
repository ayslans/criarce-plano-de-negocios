"use client"

import { ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { create } from "zustand"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { buttonVariants } from "@/components/ui/button"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { usePrototipo } from "@/features/prototipo/store"
import { nomesDocumento, planoDaStartup, type Jornada, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"
import { formatarDataExtenso } from "@/lib/formatters"

/** Confirmação levada de "Avaliar" para a lista: a exportação estática não tem parâmetros no servidor. */
export const useAviso = create(() => ({ texto: "" }))

export const nomeStartup = (id: StartupId, { perfil }: Jornada) => perfil?.startup ?? { marina: "Horta Viva", caio: "Maré Clara" }[id]

/** Na ordem das listas da API. */
export const startupsPorNome = (jornadas: Record<StartupId, Jornada>) =>
  (Object.keys(planoDaStartup) as StartupId[]).map((id) => ({ id, nome: nomeStartup(id, jornadas[id]) })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))

export function TelaAvaliacoes() {
  const startups = usePrototipo((s) => s.startups)
  const aviso = useAviso((s) => s.texto)
  const enviados = (Object.keys(planoDaStartup) as StartupId[])
    .flatMap((id) =>
      (Object.keys(nomesDocumento) as TipoDocumento[]).map((tipo) => ({ id, tipo, ...startups[id].documentos[tipo] })),
    )
    .filter((d) => d.enviadoEm)
    .sort((a, b) => Number(b.situacao === "em-avaliacao") - Number(a.situacao === "em-avaliacao"))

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
        {!enviados.some((d) => d.situacao === "em-avaliacao") && <p>Nenhum documento aguarda o seu parecer agora.</p>}
        <ul className="flex flex-col gap-4">
          {enviados.map(({ id, tipo, situacao, enviadoEm, pareceres }) => {
            const aguarda = situacao === "em-avaliacao"
            const prazo = pareceres.at(-1)?.prazo
            const acao = aguarda ? "Avaliar" : "Ver parecer"
            const startup = nomeStartup(id, startups[id])
            return (
              <li key={`${id}-${tipo}`} className="flex flex-col items-start gap-2 rounded-card border border-borda bg-superficie p-5">
                <div>
                  <h2 className="text-lg font-semibold">{nomesDocumento[tipo]}</h2>
                  <p className="text-sm text-texto-suave">{startup}</p>
                </div>
                <EtiquetaSituacao situacao={situacao} />
                {aguarda && <p>Enviado em {formatarDataExtenso(enviadoEm!)}</p>}
                {!aguarda && prazo && <p>Prazo da startup: {formatarDataExtenso(prazo)}</p>}
                <Link
                  href={`/mentor/${id}-${tipo}`}
                  aria-label={`${acao}: ${nomesDocumento[tipo]}, ${startup}`}
                  className={buttonVariants({ variant: aguarda ? "default" : "outline", className: "min-h-11" })}
                >
                  {acao}
                  <ArrowRight size={16} aria-hidden />
                </Link>
              </li>
            )
          })}
        </ul>
      </main>
    </>
  )
}
