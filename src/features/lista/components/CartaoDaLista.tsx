import { ArrowRight, ShoppingCart } from "@phosphor-icons/react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { CartaoDocumento } from "@/features/documentos/components/TelaDocumentos"
import { formatarDataExtenso } from "@/lib/formatters"

/** Em "Meus documentos". `enviadaEm`: nula enquanto o mentor não enviou a primeira lista. */
export const CartaoDaLista = ({ enviadaEm }: { enviadaEm: string | null }) => (
  <CartaoDocumento Icone={ShoppingCart} titulo="Lista de Compras" resumo="Componentes que a startup precisa adquirir para o protótipo." origem="Enviada pelo mentor">
    {enviadaEm ? (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta tom="aceito">Recebida</Etiqueta>
          <span className="text-sm">Enviada em {formatarDataExtenso(enviadaEm)}</span>
        </div>
        <Link href="/documentos/lista" aria-label="Ver lista: Lista de Compras" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
          Ver lista
          <ArrowRight size={16} aria-hidden />
        </Link>
      </>
    ) : (
      <Etiqueta>Aguardando o mentor</Etiqueta>
    )}
  </CartaoDocumento>
)
