import { useId, type ReactNode } from "react"
import { BotaoOrientacao, type Orientacao } from "./BotaoOrientacao"
import { useDica } from "./contexto-rascunho"
import { DicaDoIvo } from "./DicaDoIvo"

type Props = { titulo: string; descricao?: ReactNode; orientacao?: Orientacao; acao?: ReactNode; children: ReactNode }

export function CartaoSecao({ titulo, descricao, orientacao, acao, children }: Props) {
  const idTitulo = useId()
  const dica = useDica()
  return (
    <section
      aria-labelledby={idTitulo}
      className="flex flex-col gap-4 rounded-[var(--raio-card)] border border-borda bg-superficie p-5 transition-[transform,border-color] duration-300 ease-padrao hover:-translate-y-1 hover:border-destaque motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <h2 id={idTitulo} className="min-w-0 break-words font-heading text-lg font-semibold text-texto">
              {titulo}
            </h2>
            {orientacao && <BotaoOrientacao titulo={titulo} orientacao={orientacao} />}
          </div>
          {acao}
        </div>
        {descricao && <p className="text-sm text-texto-suave">{descricao}</p>}
      </div>
      {children}
      {orientacao && dica?.orientacao === orientacao && <DicaDoIvo finalidade={orientacao.finalidade} comIa={dica.comIa} />}
    </section>
  )
}
