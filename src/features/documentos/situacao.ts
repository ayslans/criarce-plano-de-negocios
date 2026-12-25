import { useQuery, type QueryClient } from "@tanstack/react-query"
import { lerDocumentos } from "@/features/documentos/cliente-documentos"
import { editavel, type Documentos } from "@/features/documentos/tipos"
import { modoDemo, motivoDaPausa, repetirConsulta, type ConflitoError } from "@/features/plano/cliente-planos"
import { usePlanStore } from "@/stores/usePlanStore"

const CHAVE = ["documentos"]

/** Relida ao voltar à aba: o envio e o parecer são feitos por outras pessoas. O protótipo não tem servidor. */
export const useDocumentos = () =>
  useQuery({
    queryKey: CHAVE,
    queryFn: lerDocumentos,
    enabled: !modoDemo,
    retry: repetirConsulta,
    staleTime: 0,
    refetchOnWindowFocus: true,
    networkMode: "always",
    refetchOnReconnect: true,
  })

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

/** O servidor recusou uma gravação do plano: a tela para na hora, e a releitura confirma a situação. */
export function pausar(queryClient: QueryClient, planoId: string, motivo: ConflitoError["motivo"]) {
  const situacao = motivo === "documento_aceito" ? "aceito" : "em-avaliacao"
  queryClient.setQueryData<Documentos>(
    CHAVE,
    (lidos) => lidos && { ...lidos, documentos: lidos.documentos.map((d) => (d.tipo === "plano" ? { ...d, situacao, planoId } : d)) },
  )
  void queryClient.invalidateQueries({ queryKey: CHAVE })
  void queryClient.invalidateQueries({ queryKey: ["plan", planoId] })
}
