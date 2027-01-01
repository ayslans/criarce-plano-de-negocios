import { ArrowLeft, ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { Button, buttonVariants } from "@/components/ui/button"

type Props = { hrefVoltar?: string; rotulo: string; ultima?: boolean; aoContinuar: () => void }

// No rodapé fixo, o rótulo que não cabe quebra em duas linhas dentro do botão.
export const estiloAcao = "h-auto min-h-11 min-w-0 max-lg:shrink max-lg:basis-0 max-lg:px-3 max-lg:py-1.5 max-lg:leading-tight max-lg:whitespace-normal"

/** Fixas no rodapé abaixo de 1024 px, respeitando a área segura do aparelho. */
export function AcoesEtapa({ hrefVoltar, rotulo, ultima = false, aoContinuar }: Props) {
  return (
    <div className="sticky bottom-0 z-20 flex gap-2 border-t border-borda bg-fundo px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:static lg:border-t-0 lg:px-8 lg:pt-4 lg:pb-8 print:hidden">
      {hrefVoltar && (
        <Link href={hrefVoltar} className={buttonVariants({ variant: "outline", className: `${estiloAcao} max-lg:grow` })}>
          <ArrowLeft size={16} aria-hidden />
          Voltar
        </Link>
      )}
      <Button onClick={aoContinuar} className={`${estiloAcao} max-lg:grow-2 lg:ml-auto`}>
        {rotulo}
        {!ultima && <ArrowRight size={16} aria-hidden />}
      </Button>
    </div>
  )
}
