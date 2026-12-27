"use client"

import { useRef, useState } from "react"
import { Confirmacao } from "@/components/shared/Confirmacao"
import { Button } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import type { AcoesAdministracao, Mentor } from "@/features/administracao/tipos"

const acompanha = (startups: number) => (startups ? `acompanha ${startups} ${startups === 1 ? "startup" : "startups"}` : "sem startups")

type Props = { mentor: Mentor; aoConcluir: (email: string) => void } & Pick<AcoesAdministracao, "encerrarAcesso">

export function LinhaMentor({ mentor: { id, nome, email, ativo, startups }, encerrarAcesso, aoConcluir }: Props) {
  const resumo = useRef<HTMLDivElement>(null)
  // Com valor, é o botão que abriu a confirmação.
  const [encerrando, setEncerrando] = useState<HTMLElement>()

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borda py-3">
      <div ref={resumo} tabIndex={-1} className="min-w-0 flex-[1_1_220px] text-sm wrap-anywhere">
        <strong className="text-base">{nome}</strong>
        <p className="text-texto-suave">{ativo ? `${email}, ${acompanha(startups)}` : email}</p>
      </div>
      {ativo ? (
        <Button variant="outline" className="min-h-11" aria-label={`Encerrar acesso: ${nome}, ${email}`} onClick={(e) => setEncerrando(e.currentTarget)}>
          Encerrar acesso
        </Button>
      ) : (
        <Etiqueta>Acesso encerrado</Etiqueta>
      )}
      {encerrando && (
        <Confirmacao
          titulo={`Encerrar o acesso de ${nome}, ${email}?`}
          efeito="As sessões e os vínculos terminam agora. Os registros permanecem."
          acao="Encerrar acesso"
          // O convite em aberto dela também terminou: um erro anterior naquela linha não vale mais.
          confirmar={() => encerrarAcesso(id).then(() => aoConcluir(email))}
          origem={encerrando}
          destino={resumo}
          aoFechar={() => setEncerrando(undefined)}
        />
      )}
    </li>
  )
}
