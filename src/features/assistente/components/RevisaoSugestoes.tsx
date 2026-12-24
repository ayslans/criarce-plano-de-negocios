"use client"

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import type { CampoAssistido, Rascunho } from "@/features/assistente/blocos"
import type { Sugestao } from "@/features/assistente/cliente"

type Proposta = { id: string; rotulo: string; atual: string; texto: string; marcada: boolean }
type Props = {
  campos: readonly CampoAssistido[]
  atuais: Rascunho
  sugestao: Sugestao
  /** Recebe só os textos marcados, por id do campo. */
  aplicar: (escolhidos: Rascunho) => void
}

// A IA varia o nome da lacuna: [complete aqui], [quantidade], [data]. As marcas do que foi ocultado têm a mesma forma.
const LACUNA = /\[[^[\]\n]+\]/g

function montarPropostas(campos: Props["campos"], atuais: Rascunho, sugestao: Sugestao): Proposta[] {
  return campos.flatMap(({ id, rotulo, lista }) => {
    const valores = sugestao.campos.find((c) => c.id === id)?.valores ?? []
    // Itens de lista são acrescentados: não há texto a substituir.
    const atual = lista ? "" : (atuais[id][0] ?? "")
    return valores.map((texto, i) => ({ id, rotulo: lista ? `${rotulo}, proposta ${i + 1}` : rotulo, atual, texto, marcada: !atual }))
  })
}

const nomeDaFonte = ({ arquivo, pagina }: Sugestao["fontes"][number]) => (pagina ? `${arquivo}, página ${pagina}` : arquivo)

/** Cada proposta pode ser editada, e só o que estiver marcado vai para o plano. */
export function RevisaoSugestoes({ campos, atuais, sugestao, aplicar }: Props) {
  const [propostas, setPropostas] = useState(() => montarPropostas(campos, atuais, sugestao))
  const base = useId()
  // Proposta apagada na edição não pode esvaziar o campo.
  const escolhidas = propostas.filter((p) => p.marcada && p.texto.trim())

  const mudar = (indice: number, mudanca: Partial<Proposta>) =>
    setPropostas((atual) => atual.map((p, i) => (i === indice ? { ...p, ...mudanca } : p)))

  const enviar = () => {
    const porCampo: Rascunho = {}
    for (const { id, texto } of escolhidas) (porCampo[id] ??= []).push(texto.trim())
    aplicar(porCampo)
  }

  if (propostas.length === 0)
    return <p className="px-5 py-6">Não encontramos uma sugestão para esta seção. Detalhe o Resumo do negócio e tente de novo.</p>

  return (
    <>
      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-5 py-4">
        <p className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm">
          <strong>Textos gerados por IA. Revise antes de usar.</strong> Confirme se cada afirmação é verdadeira para o seu negócio e complete
          os trechos entre [colchetes].
        </p>
        {propostas.map(({ rotulo, atual, texto, marcada }, i) => {
          const id = `${base}-${i}`
          const lacunas = [...new Set(texto.match(LACUNA))]
          return (
            <div key={id} className="flex flex-col gap-1.5">
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <input type="checkbox" checked={marcada} onChange={(e) => mudar(i, { marcada: e.target.checked })} className="size-5 shrink-0 accent-acao" />
                {rotulo}
              </label>
              {atual && (
                <p id={`${id}-atual`} className="text-sm break-words whitespace-pre-line text-texto-suave">
                  <strong>Texto atual, que será substituído se você marcar:</strong> {atual}
                </p>
              )}
              <textarea
                rows={3}
                aria-label={`Sugestão para ${rotulo}`}
                aria-describedby={[atual && `${id}-atual`, lacunas.length > 0 && `${id}-lacunas`].filter(Boolean).join(" ") || undefined}
                value={texto}
                onChange={(e) => mudar(i, { texto: e.target.value })}
                className="field-sizing-content min-h-11 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
              />
              {lacunas.length > 0 && (
                <p id={`${id}-lacunas`} className="text-sm font-medium break-words">
                  Falta completar: {lacunas.join(", ")}
                </p>
              )}
            </div>
          )
        })}
        {sugestao.fontes.length > 0 && (
          <p className="text-sm break-words text-texto-suave">Materiais consultados: {sugestao.fontes.map(nomeDaFonte).join("; ")}</p>
        )}
      </div>
      <div className="flex justify-end border-t border-borda px-5 py-3">
        <Button type="button" className="h-11" disabled={escolhidas.length === 0} onClick={enviar}>
          Aplicar selecionadas
        </Button>
      </div>
    </>
  )
}
