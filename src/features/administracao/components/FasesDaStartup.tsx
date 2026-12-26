import { Check } from "@phosphor-icons/react"
import { useState, type MouseEvent, type RefObject } from "react"
import { Confirmacao } from "@/components/shared/Confirmacao"
import { Button } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import type { AcoesAdministracao, Startup } from "@/features/administracao/tipos"
import { nomesDocumento } from "@/features/documentos/tipos"
import { FASES } from "@/features/jornada/fases"
import { formatarDataExtenso } from "@/lib/formatters"

type Props = {
  startup: Startup
  acoes: Pick<AcoesAdministracao, "concluirFase" | "desfazerFase">
  /** A linha da startup: recebe o foco se a equipe for desfeita e a lista sair da tela. */
  resumo: RefObject<HTMLElement | null>
}

export function FasesDaStartup({ startup: { id, nome, fases, desfeita }, acoes, resumo }: Props) {
  // Guardado ao abrir a confirmação: se a lista mudar com ela aberta, a pergunta e o efeito continuam os mesmos.
  const [pedida, setPedida] = useState<{ origem: HTMLElement; linha: { current: HTMLElement | null }; numero: number; desfazer: boolean }>()

  const pedir = (numero: number, desfazer: boolean) => (evento: MouseEvent<HTMLElement>) => {
    const origem = evento.currentTarget
    setPedida({ origem, linha: { current: origem.closest("li")!.querySelector("div") }, numero, desfazer })
  }

  function textos({ numero, desfazer }: { numero: number; desfazer: boolean }) {
    const fase = `fase ${numero}, ${FASES[numero - 1].titulo}`
    return desfazer
      ? {
          titulo: `Desfazer a conclusão da ${fase}, da ${nome}?`,
          efeito: `A fase volta a ficar em aberto no mapa da ${nome}. O registro anterior permanece.`,
          acao: "Desfazer",
          confirmar: () => acoes.desfazerFase(id, numero),
        }
      : {
          titulo: `Registrar a ${fase}, como concluída pela ${nome}?`,
          efeito: `A fase passa a constar como concluída no mapa da ${nome}, com o selo.`,
          acao: "Registrar conclusão",
          confirmar: () => acoes.concluirFase(id, numero),
        }
  }

  function linha({ titulo, documento }: (typeof FASES)[number], numero: number) {
    const { concluidaEm, por } = fases.find((fase) => fase.numero === numero) ?? {}
    const registro = concluidaEm ? `Registrada por ${por} em ${formatarDataExtenso(concluidaEm)}` : "Em aberto"
    const acao = concluidaEm ? "Desfazer" : "Registrar conclusão"
    return (
      <li key={numero} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borda py-3">
        <div tabIndex={-1} className="min-w-0 flex-[1_1_220px] text-sm wrap-anywhere">
          <strong className="text-base">{`${numero}. ${titulo}`}</strong>
          <p className="text-texto-suave">{documento ? `O aceite do ${nomesDocumento[documento]} conclui esta fase.` : registro}</p>
        </div>
        {concluidaEm && (
          <Etiqueta tom="aceito">
            <Check size={12} weight="bold" aria-hidden />
            Concluída
          </Etiqueta>
        )}
        {!documento && (
          <Button variant="outline" className="min-h-11" aria-label={`${acao}: ${titulo}, ${nome}`} onClick={pedir(numero, Boolean(concluidaEm))}>
            {acao}
          </Button>
        )}
      </li>
    )
  }

  return (
    <>
      {!desfeita && (
        <section id={`fases-${id}`} className="w-full pt-2">
          <h3 id={`fases-${id}-titulo`} className="pb-3 font-semibold wrap-anywhere">
            Fases da {nome}
          </h3>
          <ol aria-labelledby={`fases-${id}-titulo`}>{FASES.map((fase, i) => linha(fase, i + 1))}</ol>
        </section>
      )}
      {pedida && <Confirmacao {...textos(pedida)} origem={pedida.origem} destino={desfeita ? resumo : pedida.linha} aoFechar={() => setPedida(undefined)} />}
    </>
  )
}
