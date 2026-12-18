import Image from "next/image"
import { STARTUPS_PORTFOLIO, type StartupPortfolio } from "@/features/entrada/startups-portfolio"
import { cn } from "@/lib/utils"

function CartaoStartup({ startup, className }: { startup: StartupPortfolio; className?: string }) {
  return (
    <article
      className={cn(
        "group/cartao overflow-hidden rounded-2xl border border-white/10 bg-white/5",
        "transition-[transform,border-color] duration-300 ease-padrao hover:-translate-y-1 hover:border-destaque",
        className,
      )}
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        <Image
          src={startup.foto}
          alt={`Foto da ${startup.nome}`}
          fill
          sizes="(min-width: 1024px) 40vw, 80vw"
          className="object-cover transition-transform duration-700 ease-padrao group-hover/cartao:scale-105"
        />
      </div>
      <div className="flex flex-col gap-2 p-4">
        <p className="self-start rounded-full bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-black">
          {startup.segmento}
        </p>
        <h3 className="text-lg font-extrabold text-white">{startup.nome}</h3>
        <p className="text-sm leading-relaxed text-white/75">{startup.descricao}</p>
      </div>
    </article>
  )
}

/**
 * Desktop: rolagem vertical infinita (40 s, pausa no hover).
 * Mobile: faixa horizontal com rolagem por toque e encaixe.
 * Movimento desligado com prefers-reduced-motion.
 */
export function CarrosselPortfolio({ startups = STARTUPS_PORTFOLIO }: { startups?: readonly StartupPortfolio[] }) {
  return (
    <section aria-labelledby="carrossel-titulo" className="group relative h-full">
      <h2 id="carrossel-titulo" className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-white/60 lg:sr-only">
        Startups do portfólio
      </h2>

      <ul className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-2 lg:hidden" aria-label="Startups do portfólio">
        {startups.map((s) => (
          <li key={s.nome} className="w-[80%] max-w-xs shrink-0 snap-start sm:w-[45%]">
            <CartaoStartup startup={s} className="h-full" />
          </li>
        ))}
      </ul>

      <div className="hidden h-full overflow-hidden lg:block" aria-hidden="true">
        <div className="carrossel-vertical flex flex-col gap-4 group-hover:[animation-play-state:paused]">
          {[...startups, ...startups].map((s, i) => (
            <CartaoStartup key={`${s.nome}-${i}`} startup={s} />
          ))}
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black to-transparent" />
      </div>
    </section>
  )
}
