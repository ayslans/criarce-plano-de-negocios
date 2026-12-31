import Link from "next/link"

/** Sem `progresso`, a etapa não tem campos e fica sem barra. */
export type EtapaMenu = { numero: number; nome: string; href: string; progresso?: number }

type Props = { etapas: readonly EtapaMenu[]; atual?: number; aoNavegar?: () => void }

export function MenuEtapas({ etapas, atual, aoNavegar }: Props) {
  return (
    <nav aria-label="Etapas do plano">
      <ol className="flex flex-col gap-1">
        {etapas.map(({ numero, nome, href, progresso }) => (
          <li key={numero}>
            <Link
              href={href}
              onClick={aoNavegar}
              aria-current={numero === atual ? "step" : undefined}
              className="group relative flex min-h-11 flex-col gap-1.5 rounded-card px-3 py-2.5 text-sm transition-colors duration-150 ease-padrao hover:bg-superficie-elevada aria-[current]:bg-superficie-elevada aria-[current]:font-semibold"
            >
              <span aria-hidden className="absolute inset-y-2.5 left-0 hidden w-1 rounded-full bg-vermelho-logo group-aria-[current]:block" />
              <span>{`${numero}. ${nome}`}</span>
              {progresso !== undefined && (
                <span className="flex items-center gap-2 font-normal text-texto-suave tabular-nums">
                  <span
                    role="progressbar"
                    aria-label={`Progresso da etapa ${nome}`}
                    aria-valuenow={progresso}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 flex-1 overflow-hidden rounded-full border border-borda"
                  >
                    <span className="block h-full origin-left bg-acao transition-[width,scale] duration-700 ease-padrao starting:scale-x-0" style={{ width: `${progresso}%` }} />
                  </span>
                  <span aria-hidden className="min-w-[4ch] text-right">{`${progresso}%`}</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  )
}
