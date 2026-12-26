"use client"

import Link from "next/link"
import { useState } from "react"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { Button, buttonVariants } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { totalDeItens } from "@/features/lista/components/HistoricoDaLista"
import { Ofertas } from "@/features/lista/components/Ofertas"
import type { Envio } from "@/features/lista/tipos"
import { formatarDataExtenso } from "@/lib/formatters"
import { cn } from "@/lib/utils"

const eLink = (referencia: string) => /^https?:\/\//i.test(referencia) && URL.canParse(referencia)

/** O mentor escreve um modelo ou um endereço. */
const Referencia = ({ texto }: { texto: string }) =>
  eLink(texto) ? (
    <a href={texto} target="_blank" rel="noopener noreferrer" className={`${ESTILO_LINK} max-w-full self-start wrap-anywhere`}>
      {texto}
      <span className="sr-only">, abre em outra aba</span>
    </a>
  ) : (
    <p>Modelo: {texto}</p>
  )

/** O que a startup recebeu, do envio mais novo ao mais antigo. Só para leitura. */
export function TelaListaCompras({ envios, exemplo }: { envios: [Envio, ...Envio[]]; exemplo?: boolean }) {
  // Pela data, e não pela posição: um envio novo pode chegar com uma lista anterior aberta.
  const [escolhida, setEscolhida] = useState<string>()
  const aberto = envios.find(({ enviadaEm }) => enviadaEm === escolhida) ?? envios[0]
  const anteriores = envios.slice(1)
  const { enviadaEm, autoria, itens } = aberto

  function abrir(data?: string) {
    setEscolhida(data)
    window.scrollTo(0, 0)
  }

  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={cn(CORPO_TELA, "max-w-[860px] grid-cols-[minmax(0,1fr)]")}>
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-texto-suave">Meus documentos</span>
            <Etiqueta tom="aceito">Recebida</Etiqueta>
          </div>
          {/* A troca de lista leva o foco ao título, como a de tela. */}
          <TituloTela key={enviadaEm}>Lista de Compras</TituloTela>
          <p className="max-w-full wrap-anywhere text-texto-suave">
            Enviada por {autoria}, mentoria, em {formatarDataExtenso(enviadaEm)}.
          </p>
          {aberto !== envios[0] && (
            <Button variant="outline" className="min-h-11" onClick={() => abrir()}>
              Ver a lista mais recente
            </Button>
          )}
        </div>
        <ul className="flex min-w-0 flex-col gap-4">
          {itens.map(({ item, quantidade, especificacoes, referencia, pesquisadoEm, ofertas }, i) => (
            <li key={`${enviadaEm}-${i}`} className="flex min-w-0 flex-col gap-3 rounded-card border border-borda bg-superficie p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">{item}</h2>
                <strong className="font-semibold tabular-nums">Quantidade: {quantidade.toLocaleString("pt-BR")}</strong>
              </div>
              {especificacoes && <p className="wrap-anywhere">{especificacoes}</p>}
              {referencia && <Referencia texto={referencia} />}
              {pesquisadoEm && ofertas.length > 0 ? (
                <Ofertas item={item} ofertas={ofertas} pesquisadoEm={pesquisadoEm} exemplo={exemplo} />
              ) : (
                <p className="text-sm text-texto-suave">Sem preços pesquisados.</p>
              )}
            </li>
          ))}
        </ul>
        {anteriores.length > 0 && (
          <section aria-labelledby="anteriores" className="flex min-w-0 flex-col gap-3 rounded-card border border-borda bg-superficie p-5">
            <h2 id="anteriores" className="text-lg font-semibold">
              Listas anteriores
            </h2>
            <ul>
              {anteriores.map(({ enviadaEm: data, autoria: de, itens: { length } }) => (
                <li key={data} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-borda py-2">
                  <div className="min-w-0 flex-[1_1_220px] wrap-anywhere">
                    <strong className="font-semibold">{formatarDataExtenso(data)}</strong>
                    <p className="text-sm text-texto-suave">
                      {totalDeItens(length)}, por {de}
                    </p>
                  </div>
                  <Button variant="outline" className="min-h-11" aria-label={`Ver a lista de ${formatarDataExtenso(data)}`} disabled={data === enviadaEm} focusableWhenDisabled onClick={() => abrir(data)}>
                    Ver lista
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Link href="/planos" className={buttonVariants({ variant: "outline", className: "min-h-11 self-start justify-self-start" })}>
          Voltar aos documentos
        </Link>
      </main>
    </>
  )
}
