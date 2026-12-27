import type { QueryClient } from "@tanstack/react-query"
import { useLeitura } from "@/features/conta/leitura"
import { lerDocumentos } from "@/features/documentos/cliente-documentos"
import type { TipoDeTexto } from "@/features/documentos/secoes"
import { editavel, type Documentos, type TipoDocumento } from "@/features/documentos/tipos"
import { modoDemo, motivoDaPausa, repetirConsulta, type ConflitoError } from "@/features/plano/cliente-planos"
import { usePlanStore } from "@/stores/usePlanStore"

export const CHAVE_DOCUMENTOS = ["documentos"]

/** Relida ao voltar à aba: o envio e o parecer são feitos por outras pessoas. O protótipo não tem servidor. */
export const useDocumentos = () =>
  useLeitura(CHAVE_DOCUMENTOS, lerDocumentos, repetirConsulta, { enabled: !modoDemo, staleTime: 0, refetchOnWindowFocus: true })

/** Nula nos planos que não são o da jornada, e enquanto a situação não for conhecida. */
export function useSituacaoDoPlano(planoId: string) {
  const documento = useDocumentos().data?.documentos.find(({ tipo }) => tipo === "plano")
  return documento?.planoId === planoId ? { situacao: documento.situacao, prazo: documento.prazo } : null
}

/** Sem a situação, vale a recusa que o servidor já deu a uma gravação. */
export function usePausado(planoId: string): boolean {
  const situacao = useSituacaoDoPlano(planoId)?.situacao
  const recusado = usePlanStore((s) => s.plano?.id === planoId && Object.values(s.conflitos).some(({ motivo }) => motivoDaPausa(motivo)))
  return situacao ? !editavel(situacao) : recusado
}

export const useSituacaoDoTexto = (tipo: TipoDeTexto) => useDocumentos().data?.documentos.find((documento) => documento.tipo === tipo)

/** O servidor recusou uma gravação: a tela para na hora, e a releitura confirma a situação. `planoId`, só no plano. */
export function pausar(queryClient: QueryClient, tipo: TipoDocumento, motivo: ConflitoError["motivo"], planoId?: string) {
  const situacao = motivo === "documento_aceito" ? "aceito" : "em-avaliacao"
  queryClient.setQueryData<Documentos>(
    CHAVE_DOCUMENTOS,
    (lidos) => lidos && { ...lidos, documentos: lidos.documentos.map((d) => (d.tipo === tipo ? { ...d, situacao, planoId: planoId ?? null } : d)) },
  )
  void queryClient.invalidateQueries({ queryKey: CHAVE_DOCUMENTOS })
  void queryClient.invalidateQueries({ queryKey: planoId ? ["plan", planoId] : ["texto", tipo] })
}
