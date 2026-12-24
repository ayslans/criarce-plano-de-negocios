"use client"

import Image from "next/image"
import Link from "next/link"
import { BotaoSair } from "@/components/layout/BotaoSair"
import { Etiqueta } from "@/components/ui/etiqueta"
import { caminhoPublico } from "@/lib/caminho-publico"

type Props = { variante: "startup" | "mentor"; atual?: "jornada" | "documentos" | "avaliacoes" } | { variante: "passo"; passo: 1 | 2 }

// "Startups" (mentor) entra quando a tela existir.
const OPCOES = {
  startup: [
    { id: "jornada", rotulo: "Jornada", href: "/jornada" },
    { id: "documentos", rotulo: "Meus documentos", href: "/planos" },
  ],
  mentor: [{ id: "avaliacoes", rotulo: "Avaliações", href: "/mentor" }],
}

export function BarraJornada(props: Props) {
  return (
    // "dark": sobre o grafite, os tokens do tema escuro valem nos dois temas.
    <header className="fio-logo dark flex min-h-[75px] flex-wrap items-center gap-3 bg-grafite px-4 pt-2 pb-[11px] text-texto sm:px-6 print:hidden">
      <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={64} height={64} className="-my-1 -mr-1 -ml-2 size-16 object-contain" priority />
      <strong className="text-base font-extrabold whitespace-nowrap">Jornada Hard</strong>
      {props.variante === "passo" ? (
        <span className="text-sm">{`Passo ${props.passo} de 2`}</span>
      ) : (
        <>
          {props.variante === "mentor" && <Etiqueta tom="marca">Mentor</Etiqueta>}
          <nav aria-label="Principal" className="order-last -ml-3 flex w-full gap-1 sm:order-none sm:ml-0 sm:w-auto">
            {OPCOES[props.variante].map(({ id, rotulo, href }) => (
              <Link
                key={id}
                href={href}
                aria-current={props.atual === id ? "page" : undefined}
                className="inline-flex min-h-11 items-center px-3 text-sm decoration-azul-logo decoration-2 underline-offset-[6px] hover:underline aria-[current]:font-semibold aria-[current]:underline"
              >
                {rotulo}
              </Link>
            ))}
          </nav>
          <div className="ml-auto">
            <BotaoSair />
          </div>
        </>
      )}
    </header>
  )
}
