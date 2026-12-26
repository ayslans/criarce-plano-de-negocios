import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { Button } from "@/components/ui/button"
import { AvisoTextoNaoSalvo } from "@/features/plano/components/AvisoTextoNaoSalvo"

type Props = { texto: string; leitura: { isFetching: boolean; refetch(): unknown } }

/** No lugar de uma tela que usa o texto salvo, enquanto há texto que só existe nesta aba. */
export function FaltaSalvar({ texto, leitura: { isFetching, refetch } }: Props) {
  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={CORPO_TELA}>
        <h1 className="titulo-destaque text-2xl text-balance sm:text-3xl">Falta salvar o seu texto</h1>
        <p>{texto}</p>
        <AvisoTextoNaoSalvo />
        <Button variant="outline" className="min-h-11 justify-self-start" disabled={isFetching} focusableWhenDisabled onClick={() => void refetch()}>
          Tentar novamente
        </Button>
      </main>
    </>
  )
}
