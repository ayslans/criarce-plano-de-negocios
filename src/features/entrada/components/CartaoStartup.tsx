import { ArrowRight } from "@phosphor-icons/react"
import Image from "next/image"
import type { StartupPortfolio } from "@/features/entrada/startups-portfolio"

/** Quadro da vitrine: largura e foto 16:10 fixas, textos com no máximo duas linhas; o hover não muda o tamanho. */
export function CartaoStartup({ startup, aoAbrir }: { startup: StartupPortfolio; aoAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={aoAbrir}
      className="group/cartao flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/5 text-left text-white transition-[border-color,background-color,box-shadow] duration-300 ease-padrao outline-none hover:border-destaque hover:bg-white/[.07] hover:shadow-[0_16px_40px_-16px_rgb(42_170_226/.5)] focus-visible:border-destaque focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 focus-visible:ring-offset-black"
    >
      <span className="relative block aspect-[16/10] w-full overflow-hidden bg-white/5">
        <Image
          src={startup.foto}
          alt=""
          fill
          sizes="(min-width: 1024px) 360px, (min-width: 640px) 320px, 280px"
          className="object-cover transition-transform duration-500 ease-padrao group-hover/cartao:scale-[1.03]"
        />
      </span>
      <span className="flex flex-1 flex-col gap-2 p-4">
        <span className="self-start rounded-full bg-white px-3 py-1 text-[11px] font-bold tracking-wide text-black uppercase">{startup.segmento}</span>
        <span className="line-clamp-2 text-lg leading-snug font-extrabold">{startup.nome}</span>
        <span className="line-clamp-2 text-sm leading-relaxed text-white/75">{startup.descricao}</span>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-bold text-white/60 transition-colors duration-200 group-hover/cartao:text-destaque group-focus-visible/cartao:text-destaque">
          Conhecer projeto
          <ArrowRight size={16} weight="bold" aria-hidden className="transition-transform duration-200 group-hover/cartao:translate-x-0.5" />
        </span>
      </span>
    </button>
  )
}
