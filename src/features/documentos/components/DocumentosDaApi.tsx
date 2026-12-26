"use client"

import { Plus } from "@phosphor-icons/react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { ESTILO_LINK } from "@/components/layout/BarraJornada"
import { Button } from "@/components/ui/button"
import { useLeitura } from "@/features/conta/leitura"
import { TelaDocumentos, type DocumentoNaTela } from "@/features/documentos/components/TelaDocumentos"
import { enderecosDoTexto } from "@/features/documentos/secoes"
import { useDocumentos } from "@/features/documentos/situacao"
import { useNome } from "@/features/jornada/nome"
import { CartaoDaLista } from "@/features/lista/components/CartaoDaLista"
import { clientePlanos } from "@/features/plano/cliente-planos"
import { AvisoPendencias } from "@/features/plano/components/AvisoPendencias"
import { useSessaoExpirada } from "@/features/plano/useSessaoExpirada"
import { SessaoExpiradaError } from "@/lib/api"
import { formatarData } from "@/lib/formatters"

const listar = () => clientePlanos.listar()

export function DocumentosDaApi() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const planos = useLeitura(["plans"], listar)
  const documentos = useDocumentos()
  const { nome, lendo } = useNome()
  const novo = useMutation({
    mutationFn: () => clientePlanos.criar("Novo plano"),
    onSuccess: (plano) => {
      void queryClient.invalidateQueries({ queryKey: ["plans"] })
      router.push(`/planos/${plano.id}/capa`)
    },
  })

  const sessaoExpirada = [planos.error, documentos.error, novo.error].some((e) => e instanceof SessaoExpiradaError)
  const pendencia = useSessaoExpirada(sessaoExpirada)
  if (planos.isPending || documentos.isPending || lendo)
    return (
      <TelaDocumentos nome={null}>
        <p className="text-texto-suave">Carregando documentos</p>
      </TelaDocumentos>
    )

  const criarPlano = (rotulo: string, icone?: ReactNode) => (
    <Button className="min-h-11" onClick={() => novo.mutate()} disabled={novo.isPending || novo.isSuccess}>
      {icone}
      {rotulo}
    </Button>
  )

  const lista = planos.data
  const situacoes = documentos.data?.documentos ?? []
  const documento = situacoes.find(({ tipo }) => tipo === "plano")
  // Antes do primeiro envio, um só plano é o da jornada. Com mais de um, a escolha é feita no envio.
  const daJornada = documento?.planoId ?? (lista?.length === 1 ? lista[0].id : null)
  const rascunhos = lista?.filter(({ id }) => !documento || id !== daJornada) ?? []

  function paraTela(): DocumentoNaTela[] {
    const textos = situacoes.flatMap(({ tipo, situacao, prazo }) => (tipo === "plano" ? [] : { tipo, situacao, prazo, ...enderecosDoTexto(tipo) }))
    if (!lista || (!documento && lista.length > 0)) return textos
    const antesDoEnvio = lista.length > 0 ? "em-preenchimento" : "nao-iniciado"
    return [
      {
        tipo: "plano",
        situacao: documento?.planoId ? documento.situacao : antesDoEnvio,
        prazo: documento?.prazo ?? null,
        resumo: lista.find(({ id }) => id === daJornada)?.nome,
        editar: daJornada && `/planos/${daJornada}/capa`,
        ler: `/planos/${daJornada}/relatorio`,
        comecar: criarPlano("Começar"),
      },
      ...textos,
    ]
  }

  function sobreRascunhos() {
    if (!daJornada) return "Ao enviar, você escolhe qual deles segue na jornada."
    return rascunhos.length > 0 ? "Outros planos da equipe, fora da jornada." : "Outros planos ficam aqui, fora da jornada."
  }

  const semPlanos = !lista && { texto: "Não foi possível carregar os planos.", leitura: planos }
  const semSituacao = !documento && { texto: "Não foi possível carregar a situação dos documentos.", leitura: documentos }
  const falha = semPlanos || semSituacao
  return (
    <TelaDocumentos nome={nome} documentos={paraTela()} outros={documentos.data?.lista && <CartaoDaLista enviadaEm={documentos.data.lista.enviadaEm} />}>
      {sessaoExpirada && pendencia ? (
        <AvisoPendencias pendencia={pendencia} />
      ) : (
        <>
          {novo.isError && <p role="alert" className="text-negativo">Não foi possível criar o plano.</p>}
          {falha && (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="text-negativo">{falha.texto}</p>
              <Button variant="outline" className="min-h-11 aria-disabled:opacity-50" disabled={falha.leitura.isFetching} focusableWhenDisabled onClick={() => void falha.leitura.refetch()}>
                Tentar novamente
              </Button>
            </div>
          )}
        </>
      )}
      {Boolean(lista?.length) && (
        <section className="flex min-w-0 flex-col gap-3 rounded-card border border-borda bg-superficie p-5">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-4">
            {/* Sem a situação, não se sabe qual é o da jornada. */}
            <h2 className="text-lg font-semibold">{documento ? "Rascunhos" : "Planos de Negócios"}</h2>
            {criarPlano("Novo plano", <Plus size={16} aria-hidden />)}
          </div>
          {documento && <p className="text-sm text-texto-suave">{sobreRascunhos()}</p>}
          {rascunhos.length > 0 && (
            <ul>
              {rascunhos.map((plano) => (
                <li key={plano.id} className="flex flex-wrap items-center justify-between gap-x-4 border-t border-borda py-2">
                  <div className="min-w-0 flex-[1_1_220px] wrap-anywhere">
                    <strong className="font-semibold">{plano.nome}</strong>
                    <p className="text-sm tabular-nums text-texto-suave">Atualizado em {formatarData(plano.atualizadoEm)}</p>
                  </div>
                  <Link href={`/planos/${plano.id}/capa`} aria-label={`Abrir: ${plano.nome}`} className={ESTILO_LINK}>
                    Abrir
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </TelaDocumentos>
  )
}
