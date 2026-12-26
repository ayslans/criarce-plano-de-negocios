import { ESTILO_LINK } from "@/components/layout/BarraJornada"
import { Button } from "@/components/ui/button"
import type { Oferta } from "@/features/lista/tipos"
import { formatarDataExtenso, formatarMoeda } from "@/lib/formatters"

type Props = {
  item: string
  ofertas: Oferta[]
  pesquisadoEm: string
  /** No protótipo, as ofertas são fictícias. */
  exemplo?: boolean
  /** Só na tela do mentor. */
  retirar?: (oferta: Oferta) => void
}

const enderecoDe = (link: string) => new URL(link).hostname.replace(/^www\./, "")

/** Da mais barata à mais cara, como vêm do servidor. */
export function Ofertas({ item, ofertas, pesquisadoEm, exemplo = false, retirar }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="font-semibold">Ofertas encontradas</h3>
      <ul>
        {ofertas.map((oferta) => {
          const { loja, produto, precoCentavos, link } = oferta
          return (
            <li key={link} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-borda py-2">
              <div className="min-w-0 flex-[1_1_220px] wrap-anywhere">
                <strong className="font-semibold">{loja}</strong>
                <p className="text-sm text-texto-suave">{produto}</p>
              </div>
              <strong className="font-semibold tabular-nums">{formatarMoeda(precoCentavos / 100)}</strong>
              <a href={link} target="_blank" rel="noopener noreferrer" className={`${ESTILO_LINK} min-w-0 wrap-anywhere`}>
                Ver em {enderecoDe(link)}
                <span className="sr-only">, abre em outra aba</span>
              </a>
              {retirar && (
                <Button variant="outline" className="min-h-11" aria-label={`Retirar a oferta de ${loja}: ${item}`} onClick={() => retirar(oferta)}>
                  Retirar
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-sm text-texto-suave">
        {exemplo
          ? "Exemplo de pesquisa de preços"
          : `Preços pesquisados em ${formatarDataExtenso(pesquisadoEm)}, no Google, por meio do Serper, sem o frete. Confira no site antes de comprar.`}
      </p>
    </div>
  )
}
