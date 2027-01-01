"use client"

import { Info, X } from "@phosphor-icons/react"
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Button } from "@/components/ui/button"

type Orientacao = {
  finalidade: string
  itens: readonly { campo: string; como: string; exemplo?: string }[]
  leitura?: true
}

type Props = { titulo: string; descricao?: string; orientacao?: Orientacao; acao?: ReactNode; children: ReactNode }

/** Cartão da seção com a orientação "(i)" no fluxo. A dica do Ivo, quando houver, é o último filho. */
export function PainelOrientacao({ titulo, descricao, orientacao, acao, children }: Props) {
  const id = useId()
  const gatilho = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)

  const fechar = () => {
    setAberto(false)
    gatilho.current?.focus()
  }
  // Só no (i) e no painel: em um campo, Esc não pode tirar o foco de quem escreve.
  const fecharComEsc = (evento: KeyboardEvent) => {
    if (aberto && evento.key === "Escape") fechar()
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="flex min-w-0 flex-col gap-4 rounded-card border border-borda bg-superficie p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <h2 id={`${id}-titulo`} className="min-w-0 text-lg font-semibold wrap-anywhere">
            {titulo}
          </h2>
          {orientacao && (
            <button
              ref={gatilho}
              type="button"
              aria-label={`${orientacao.leitura ? "Como ler" : "Como preencher"}: ${titulo}`}
              aria-expanded={aberto}
              aria-controls={aberto ? `${id}-painel` : undefined}
              onClick={() => (aberto ? fechar() : setAberto(true))}
              onKeyDown={fecharComEsc}
              className="-my-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-texto-suave transition-colors duration-150 ease-padrao hover:border-borda hover:bg-superficie-elevada hover:text-texto aria-expanded:border-borda aria-expanded:bg-superficie-elevada aria-expanded:text-texto print:hidden"
            >
              <Info size={22} weight="bold" aria-hidden />
            </button>
          )}
        </div>
        {acao}
      </div>
      {descricao && <p className="text-sm text-texto-suave">{descricao}</p>}
      {orientacao && aberto && (
        <section
          id={`${id}-painel`}
          aria-labelledby={`${id}-painel-titulo`}
          onKeyDown={fecharComEsc}
          className="entrar-cascata flex flex-col gap-3 rounded-lg border border-l-4 border-borda border-l-link bg-superficie-elevada p-4 text-sm print:hidden"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 id={`${id}-painel-titulo`} className="min-w-0 text-base font-semibold wrap-anywhere">
              {titulo}
            </h3>
            <Button variant="outline" size="icon" className="size-11" aria-label="Fechar" onClick={fechar}>
              <X size={16} aria-hidden />
            </Button>
          </div>
          <p>{orientacao.finalidade}</p>
          <dl className="flex flex-col gap-3">
            {orientacao.itens.map(({ campo, como, exemplo }) => (
              <div key={campo} className="flex flex-col gap-1">
                <dt className="font-semibold">{campo}</dt>
                <dd>{como}</dd>
                {exemplo && <dd className="self-start rounded-lg bg-superficie px-2 py-0.5 text-texto-suave">{`Exemplo: ${exemplo}`}</dd>}
              </div>
            ))}
          </dl>
        </section>
      )}
      {children}
    </section>
  )
}
