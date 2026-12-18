import { STARTUPS_EXEMPLO, type StartupExemplo } from "@/features/entrada/startups-exemplo"

function CartaoStartup({ startup }: { startup: StartupExemplo }) {
  return (
    <article className="rounded-xl border border-borda bg-superficie-elevada p-4 transition-[transform,border-color] duration-300 ease-padrao hover:-translate-y-1 hover:border-destaque">
      <p className="inline-block rounded-full border border-borda px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-texto-suave">
        {startup.segmento}
      </p>
      <h3 className="mt-2 font-heading text-lg font-bold text-texto">{startup.nome}</h3>
      <p className="text-sm text-texto-suave">{startup.descricao}</p>
      <p className="mt-1 text-xs text-texto-suave">{startup.cidade}</p>
    </article>
  )
}

/** Rolagem vertical infinita (40 s), pausa no hover e para com movimento reduzido. */
export function CarrosselPortfolio({ startups = STARTUPS_EXEMPLO }: { startups?: readonly StartupExemplo[] }) {
  return (
    <section aria-labelledby="carrossel-titulo" className="group relative h-full overflow-hidden">
      <h2 id="carrossel-titulo" className="sr-only">
        Startups do portfólio (exemplos fictícios)
      </h2>
      <div className="carrossel-vertical flex flex-col gap-4 group-hover:[animation-play-state:paused]">
        <ul className="flex flex-col gap-4">
          {startups.map((s) => (
            <li key={s.nome}>
              <CartaoStartup startup={s} />
            </li>
          ))}
        </ul>
        <ul aria-hidden="true" className="flex flex-col gap-4">
          {startups.map((s) => (
            <li key={s.nome}>
              <CartaoStartup startup={s} />
            </li>
          ))}
        </ul>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-superficie to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-superficie to-transparent" />
    </section>
  )
}
