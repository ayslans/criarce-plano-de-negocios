import Link from "next/link"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { ETAPAS, telaPorSlug } from "@/lib/etapas"
import { cn } from "@/lib/utils"

type Props = { planId: string; slug: string; progresso: Record<number, number> }

export function Sidebar({ planId, slug, progresso }: Props) {
  const atual = telaPorSlug(slug)?.etapa.numero
  return (
    <aside className="flex w-full flex-col gap-4 print:hidden border-b border-borda bg-superficie p-4 md:w-64 md:border-r md:border-b-0">
      {planId && (
      <nav aria-label="Etapas do plano">
        <ol className="flex flex-col gap-1">
          {ETAPAS.map((etapa) => {
            const percentual = Math.min(100, Math.max(0, progresso[etapa.numero] ?? 0))
            return (
              <li key={etapa.numero}>
                <Link
                  href={`/planos/${planId}/${etapa.telas[0].slug}`}
                  aria-current={etapa.numero === atual ? "step" : undefined}
                  className={cn(
                    "block rounded-lg px-3 py-2 transition-colors duration-150 ease-padrao hover:bg-superficie-elevada",
                    etapa.numero === atual && "bg-superficie-elevada font-semibold",
                  )}
                >
                  <span className="text-sm">{etapa.numero}. {etapa.nome}</span>
                  <span
                    role="progressbar"
                    aria-label={`Progresso da etapa ${etapa.nome}`}
                    aria-valuenow={percentual}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-borda/30"
                  >
                    <span
                      className="block h-full rounded-full bg-destaque transition-[width] duration-700 ease-padrao"
                      style={{ width: `${percentual}%` }}
                    />
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      </nav>
      )}
      <div className="mt-auto">
        <ThemeToggle />
      </div>
    </aside>
  )
}

