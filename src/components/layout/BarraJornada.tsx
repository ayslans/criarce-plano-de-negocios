"use client"

import Image from "next/image"
import Link from "next/link"
import { BotaoSair } from "@/components/layout/BotaoSair"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { Etiqueta } from "@/components/ui/etiqueta"
import { Passos } from "@/components/ui/passos"
import { caminhoPublico } from "@/lib/caminho-publico"
import { cn } from "@/lib/utils"

type Props =
  | { variante: "startup" | "mentor" | "criarce"; atual?: "jornada" | "documentos" | "avaliacoes" | "startups" | "administracao" }
  // Sem `passo`: a trilha já é a da equipe, e não há segundo passo.
  | { variante: "passo"; passo?: 1 | 2 }
  // Conta com acesso encerrado: sem opções, só tema e Sair.
  | { variante: "inativa" }

const OPCOES = {
  startup: [
    { id: "jornada", rotulo: "Jornada", href: "/jornada" },
    { id: "documentos", rotulo: "Meus documentos", href: "/planos" },
  ],
  mentor: [
    { id: "avaliacoes", rotulo: "Avaliações", href: "/mentor" },
    { id: "startups", rotulo: "Startups", href: "/mentor/startups" },
  ],
  criarce: [{ id: "administracao", rotulo: "Administração", href: "/administracao" }],
}

const ETIQUETAS = { mentor: "Mentor", criarce: "CriarCE" }

/** Corpo e links das telas que ficam abaixo desta barra. */
export const CORPO_TELA = "entrar-tela mx-auto grid w-full max-w-[1120px] gap-6 px-4 py-5 sm:p-8"
export const ESTILO_LINK = "inline-flex min-h-11 items-center text-sm font-semibold underline decoration-azul-logo underline-offset-4"

// "dark": sobre o grafite, os tokens do tema escuro valem nos dois temas. Fica fora do botão de tema, cujo ícone depende do tema real.
const SOBRE_GRAFITE = "dark contents text-texto"

export function BarraJornada(props: Props) {
  const etiqueta = props.variante === "mentor" || props.variante === "criarce" ? ETIQUETAS[props.variante] : undefined
  return (
    <header className="fio-logo flex min-h-[75px] flex-wrap items-center gap-3 bg-grafite px-4 pt-2 pb-[11px] sm:px-6 print:hidden">
      <div className={SOBRE_GRAFITE}>
        <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={64} height={64} className="-my-1 -mr-1 -ml-2 size-16 object-contain" priority />
        {/* Com etiqueta, o nome sai da vista no celular, para a barra caber em duas linhas. */}
        <strong className={cn("text-base font-extrabold whitespace-nowrap", etiqueta && "max-sm:sr-only")}>Jornada Hard</strong>
        {props.variante === "passo" && props.passo && (
          <div className="order-last w-full sm:order-none sm:w-auto">
            <Passos atual={props.passo} total={2} />
          </div>
        )}
        {props.variante !== "passo" && props.variante !== "inativa" && (
          <>
            {etiqueta && <Etiqueta tom="marca">{etiqueta}</Etiqueta>}
            <nav aria-label="Principal" className="order-last -ml-3 flex w-full gap-1 sm:order-none sm:ml-0 sm:w-auto">
              {/* Sem prefetch: sem sessão, o Next guardaria o redirecionamento do proxy e o reusaria depois do login. */}
              {OPCOES[props.variante].map(({ id, rotulo, href }) => (
                <Link
                  key={id}
                  href={href}
                  prefetch={false}
                  aria-current={props.atual === id ? "page" : undefined}
                  className="inline-flex min-h-11 items-center px-3 text-sm decoration-azul-logo decoration-2 underline-offset-[6px] hover:underline aria-[current]:font-semibold aria-[current]:underline"
                >
                  {rotulo}
                </Link>
              ))}
            </nav>
          </>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle className="size-11 border-white/50 text-white hover:text-white focus-visible:ring-azul-logo focus-visible:ring-offset-grafite" />
        <div className={SOBRE_GRAFITE}>
          <BotaoSair />
        </div>
      </div>
    </header>
  )
}
