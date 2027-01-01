import { Cloud, CloudArrowUp, CloudCheck, WarningCircle } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

const SITUACOES = {
  salvo: { Icone: CloudCheck, texto: "Salvo", estilo: "text-positivo" },
  salvando: { Icone: CloudArrowUp, texto: "Salvando", estilo: "text-texto-suave" },
  pendente: { Icone: Cloud, texto: "Alterações pendentes", estilo: "text-texto-suave" },
  erro: { Icone: WarningCircle, texto: "Não salvo", estilo: "font-semibold text-negativo" },
  conflito: { Icone: WarningCircle, texto: "Não salvo, escolha o texto", estilo: "font-semibold text-negativo" },
}

/** O tempo, como "há 2 min", fica fora da região para o leitor de tela não repetir o aviso. */
export function AvisoSalvamento({ situacao, tempo }: { situacao: keyof typeof SITUACOES; tempo?: string }) {
  const { Icone, texto, estilo } = SITUACOES[situacao]
  return (
    <p className={cn("inline-flex min-h-6 items-center gap-1.5 text-sm tabular-nums", estilo)}>
      <Icone size={18} weight="duotone" aria-hidden className="shrink-0" />
      <span role="status">{texto}</span>
      {situacao === "salvo" && tempo && <span>{tempo}</span>}
    </p>
  )
}
