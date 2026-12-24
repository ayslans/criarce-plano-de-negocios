import type { ComponentProps, ReactNode } from "react"
import { Personagem } from "@/components/ui/personagem"
import { BarraJornada, CORPO_TELA } from "@/features/prototipo/components/BarraJornada"
import { TituloTela } from "@/features/prototipo/components/TituloTela"
import { nomesDocumento, type TipoDocumento } from "@/features/prototipo/tipos"

type Props = { tipo: TipoDocumento; titulo: string; pose: ComponentProps<typeof Personagem>["pose"]; fala: string; children: ReactNode }

/** Envio e parecer: o Ivo de um lado e o conteúdo do outro, como nas prévias. */
export function TelaGuiada({ tipo, titulo, pose, fala, children }: Props) {
  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={`${CORPO_TELA} md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-10`}>
        <Personagem pose={pose} coluna>
          {fala}
        </Personagem>
        <div className="flex min-w-0 flex-col items-start gap-6">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-texto-suave">{nomesDocumento[tipo]}</span>
            <TituloTela>{titulo}</TituloTela>
          </div>
          {children}
        </div>
      </main>
    </>
  )
}
