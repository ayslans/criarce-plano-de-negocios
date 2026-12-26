"use client"

import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { estiloControle } from "@/components/shared/CampoFormulario"
import { Confirmacao } from "@/components/shared/Confirmacao"
import { Button } from "@/components/ui/button"
import { FasesDaStartup } from "@/features/administracao/components/FasesDaStartup"
import type { AcoesAdministracao, Mentor, Startup } from "@/features/administracao/tipos"
import { RecusaError } from "@/lib/api"
import { cn } from "@/lib/utils"

/** Com o e-mail, porque dois mentores podem ter o mesmo nome. */
function situacao({ pessoas, mentor }: Startup, mentores: Mentor[]) {
  const email = mentores.find(({ id }) => id === mentor?.id)?.email
  const mentoria = mentor ? `com mentoria de ${[mentor.nome, email].filter(Boolean).join(", ")}` : "sem mentor"
  return `${pessoas} ${pessoas === 1 ? "pessoa" : "pessoas"}, ${mentoria}`
}

type Props = {
  startup: Startup
  /** Só os que têm acesso. */
  mentores: Mentor[]
  acoes: Pick<AcoesAdministracao, "vincular" | "encerrarVinculo" | "concluirFase" | "desfazerFase">
}

export function LinhaStartup({ startup, mentores, acoes }: Props) {
  const { id, nome, mentor, vinculoId, desfeita } = startup
  const campo = useRef<HTMLSelectElement>(null)
  const resumo = useRef<HTMLDivElement>(null)
  const [escolha, setEscolha] = useState("")
  const [aberta, setAberta] = useState(false)
  // Guardado ao abrir a confirmação: se a lista mudar com ela aberta, a pergunta e o efeito continuam sobre o mesmo vínculo.
  const [encerrando, setEncerrando] = useState<{ origem: HTMLElement; vinculoId: string; mentor: string }>()
  // Quem perdeu o acesso sai das opções, e não pode continuar escolhido sem aparecer.
  const escolhido = mentores.some((m) => m.id === escolha) ? escolha : ""
  const escolhe = !desfeita && !mentor && mentores.length > 0

  const vinculo = useMutation({
    mutationFn: async (mentorId: string) => {
      if (!mentorId) throw new RecusaError("Escolha um mentor.")
      await acoes.vincular(mentorId, id)
    },
    networkMode: "always",
    // Sem isso, depois de encerrar o vínculo a mesma pessoa voltaria escolhida.
    onSuccess: () => setEscolha(""),
    onError: (_, mentorId) => !mentorId && campo.current?.focus(),
  })
  const { isPending, isIdle } = vinculo
  const semEscolha = vinculo.isError && !vinculo.variables && !escolhido
  const erro = semEscolha || vinculo.variables ? vinculo.error : null

  // A releitura pode retirar a escolha e o botão que tinha o foco, antes ou depois de o pedido terminar.
  useEffect(() => {
    if (!isIdle && !isPending && !escolhe && document.activeElement === document.body) resumo.current?.focus()
  }, [isIdle, isPending, escolhe])

  // O botão inativo continua a receber foco, e por isso ainda envia o formulário.
  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!isPending) vinculo.mutate(escolhido)
  }

  const fases = !desfeita && (
    <Button
      variant="outline"
      className="min-h-11"
      aria-label={`Fases: ${nome}`}
      aria-expanded={aberta}
      aria-controls={aberta ? `fases-${id}` : undefined}
      onClick={() => setAberta(!aberta)}
    >
      Fases
    </Button>
  )

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borda py-3">
      <div ref={resumo} tabIndex={-1} className="min-w-0 flex-[1_1_220px] text-sm wrap-anywhere">
        <strong className="text-base">{nome}</strong>
        {!desfeita && <p className="text-texto-suave">{situacao(startup, mentores)}</p>}
        {desfeita && !erro && <p>Esta equipe foi desfeita.</p>}
        {!desfeita && !mentor && mentores.length === 0 && <p>Convide um mentor para definir quem acompanha.</p>}
      </div>
      <div className={cn("flex min-w-0 flex-col gap-2", escolhe ? "flex-[0_1_440px]" : "max-w-[440px]")}>
        {!escolhe && (
          <div className="flex flex-wrap gap-2 empty:hidden md:justify-end">
            {fases}
            {mentor && vinculoId && (
              <Button
                variant="outline"
                className="min-h-11"
                aria-label={`Encerrar vínculo: ${nome}`}
                onClick={(e) => setEncerrando({ origem: e.currentTarget, vinculoId, mentor: mentor.nome })}
              >
                Encerrar vínculo
              </Button>
            )}
          </div>
        )}
        {escolhe && (
          <form noValidate onSubmit={enviar} className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
              <label htmlFor={`mentor-${id}`} className="text-sm font-medium wrap-anywhere">
                Mentor da {nome}
              </label>
              <select
                ref={campo}
                id={`mentor-${id}`}
                value={escolhido}
                onChange={(e) => setEscolha(e.target.value)}
                aria-invalid={semEscolha}
                aria-describedby={`mentor-${id}-aviso`}
                className={estiloControle}
              >
                <option value="">Escolha um mentor</option>
                {mentores.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}, {m.email}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="outline" className="min-h-11 aria-disabled:opacity-50" aria-label={`Vincular mentor: ${nome}`} disabled={isPending} focusableWhenDisabled>
              Vincular mentor
            </Button>
            {fases}
          </form>
        )}
        {/* No mesmo lugar quando a linha muda de forma: a explicação não some com o campo. */}
        <div id={`mentor-${id}-aviso`} className="empty:hidden">
          <AvisoFalha erro={erro} acao="concluir" />
        </div>
      </div>
      {aberta && <FasesDaStartup startup={startup} acoes={acoes} resumo={resumo} />}
      {encerrando && (
        <Confirmacao
          titulo={`Encerrar o vínculo de ${encerrando.mentor} com a ${nome}?`}
          efeito={`${encerrando.mentor} deixa de ver a situação dos documentos da ${nome}. Os registros permanecem.`}
          acao="Encerrar vínculo"
          confirmar={() => acoes.encerrarVinculo(encerrando.vinculoId).then(vinculo.reset)}
          origem={encerrando.origem}
          destino={resumo}
          aoFechar={() => setEncerrando(undefined)}
        />
      )}
    </li>
  )
}
