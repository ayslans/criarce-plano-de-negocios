"use client"

import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { Button } from "@/components/ui/button"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { enviarDocumento } from "@/features/documentos/cliente-documentos"
import { TelaEnvio, type Candidato } from "@/features/documentos/components/TelaEnvio"
import { CHAVE_DOCUMENTOS, useDocumentos } from "@/features/documentos/situacao"
import { editavel, type Documentos } from "@/features/documentos/tipos"
import { CHAVE_AVANCO } from "@/features/jornada/avanco"
import { lerJornada } from "@/features/jornada/cliente-jornada"
import { clientePlanos, novaChave, repetirConsulta, type PlanoAberto } from "@/features/plano/cliente-planos"
import { faltasDoPlano } from "@/features/plano/completude"
import { AvisoTextoNaoSalvo } from "@/features/plano/components/AvisoTextoNaoSalvo"
import { salvarPendentes } from "@/features/plano/hooks"
import { resumoDoPlano } from "@/features/plano/secoes-salvaveis"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"
import { planosPorSalvar, usePlanStore } from "@/stores/usePlanStore"

/** O mentor lê o que está no servidor: o que falta gravar nesta aba vai antes da leitura. */
async function lerPlanos(queryClient: QueryClient, planoId: string | null): Promise<PlanoAberto[]> {
  await salvarPendentes(queryClient)
  const ids = planoId ? [planoId] : (await clientePlanos.listar()).map(({ id }) => id)
  return Promise.all(ids.map((id) => clientePlanos.obter(id)))
}

// O texto que não pôde ser salvo pede uma ação da pessoa: repetir sozinho só adiaria o aviso.
const repetirLeitura = (falhas: number, erro: Error) => planosPorSalvar(usePlanStore.getState()).length === 0 && repetirConsulta(falhas, erro)

const paraTela = (plano: PlanoAberto): Candidato => ({
  id: plano.id,
  nome: resumoDoPlano(plano).nome,
  href: `/planos/${plano.id}/capa`,
  faltas: faltasDoPlano(plano),
})

export function EnvioDaApi() {
  const queryClient = useQueryClient()
  const documentos = useDocumentos()
  const jornada = useLeitura(["jornada"], lerJornada)
  const documento = documentos.data?.documentos.find(({ tipo }) => tipo === "plano")
  const aberto = Boolean(documento && editavel(documento.situacao) && !documento.impedimento)
  // Lidos de novo a cada abertura, e só nela: a versão enviada precisa ser a do texto que a pessoa teve a chance de conferir.
  const planos = useLeitura(["envio", documento?.planoId ?? null], () => lerPlanos(queryClient, documento?.planoId ?? null), repetirLeitura, {
    enabled: aberto,
    gcTime: 0,
    refetchOnReconnect: false,
  })
  const pedido = useRef<{ corpo: string; chave: string }>(undefined)
  const porSalvar = usePlanStore((s) => planosPorSalvar(s).length > 0)

  if (!documento) return <EsperaDaLeitura leitura={documentos} variante="startup" falha="Não foi possível carregar a situação do documento." />
  if (!jornada.data) return <EsperaDaLeitura leitura={jornada} variante="startup" falha="Não foi possível carregar sua jornada." />
  if (aberto && !planos.data) {
    if (planos.error && !(planos.error instanceof SessaoExpiradaError) && porSalvar)
      return (
        <>
          <BarraJornada variante="startup" atual="documentos" />
          <main className={CORPO_TELA}>
            <h1 className="titulo-destaque text-2xl text-balance sm:text-3xl">Falta salvar o seu texto</h1>
            <p>O envio usa o texto salvo. Resolva o que falta e volte para enviar.</p>
            <AvisoTextoNaoSalvo />
            <Button variant="outline" className="min-h-11 justify-self-start" disabled={planos.isFetching} focusableWhenDisabled onClick={() => void planos.refetch()}>
              Tentar novamente
            </Button>
          </main>
        </>
      )
    return <EsperaDaLeitura leitura={planos} variante="startup" falha="Não foi possível carregar o seu plano." />
  }

  async function enviar(planoId: string) {
    const versao = planos.data?.find(({ id }) => id === planoId)?.versao
    if (!versao) throw new Error("Resposta sem Plano-Versao")
    // A mesma chave até haver uma resposta definitiva: o envio sem resposta pode ter dado certo.
    const corpo = `${planoId} ${versao}`
    const { chave } = (pedido.current = pedido.current?.corpo === corpo ? pedido.current : { corpo, chave: novaChave() })
    try {
      const enviado = await enviarDocumento("plano", { planoId, versao }, chave)
      // Uma releitura pedida antes do envio traria a situação antiga de volta.
      await queryClient.cancelQueries({ queryKey: CHAVE_DOCUMENTOS })
      queryClient.setQueryData<Documentos>(CHAVE_DOCUMENTOS, (lidos) => lidos && { ...lidos, documentos: lidos.documentos.map((d) => (d.tipo === enviado.tipo ? enviado : d)) })
      // O mapa não pode abrir pedindo que a pessoa continue o que acabou de enviar.
      void queryClient.invalidateQueries({ queryKey: CHAVE_AVANCO, refetchType: "all" })
    } catch (erro) {
      if (!(erro instanceof RecusaError)) throw erro
      pedido.current = undefined
      const doTexto = erro.motivo === "documento_alterado" || erro.motivo === "documento_incompleto"
      await (doTexto ? planos.refetch() : documentos.refetch())
      throw erro
    }
  }

  const { perfil } = jornada.data.jornada ?? {}
  const planoDaJornada = documento.planoId && { id: documento.planoId, nome: "", href: `/planos/${documento.planoId}/capa`, faltas: [] }
  return (
    <TelaEnvio
      {...documento}
      nome={perfil?.nome ?? jornada.data.nomeSugerido}
      planos={planos.data?.map(paraTela) ?? (planoDaJornada ? [planoDaJornada] : [])}
      avisoPorEmail={documentos.data!.avisoPorEmail}
      unico
      enviar={enviar}
    />
  )
}
