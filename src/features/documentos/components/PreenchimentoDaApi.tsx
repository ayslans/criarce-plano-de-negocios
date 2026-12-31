"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect } from "react"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { useEnvioAoSair } from "@/components/shared/useEnvioAoSair"
import { AssistenteDocumento } from "@/features/assistente/components/AssistenteDocumento"
import { useAssistente } from "@/features/assistente/components/DialogoAssistente"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { lerTexto, type TextoAberto } from "@/features/documentos/cliente-textos"
import { AvisoConflitoTexto } from "@/features/documentos/components/AvisoConflitoTexto"
import { TelaPreenchimento } from "@/features/documentos/components/TelaPreenchimento"
import { agendarTexto, chaveDoTexto, salvarTextos } from "@/features/documentos/salvar-textos"
import { SECOES, type TipoDeTexto } from "@/features/documentos/secoes"
import { useDocumentos, useSituacaoDoTexto } from "@/features/documentos/situacao"
import { editavel } from "@/features/documentos/tipos"
import { motivoDaPausa, repetirConsulta } from "@/features/plano/cliente-planos"
import { SemSessao } from "@/features/plano/components/SemSessao"
import { useSessaoExpirada } from "@/features/plano/useSessaoExpirada"
import { SessaoExpiradaError } from "@/lib/api"
import {
  cabeNaSecao,
  editarTexto,
  receberEnviado,
  receberLeitura,
  retomarEscolhas,
  situacaoDosTextos,
  textosPorSalvar,
  useTextosStore,
  type EmEdicao,
  type SecoesEmEdicao,
} from "@/stores/useTextosStore"

/** A seção do texto em que a pessoa está. */
const campoEmFoco = () => (document.activeElement?.matches("textarea") ? document.activeElement.closest("section")?.id : undefined)

const contar = (texto: string) => [...texto].length.toLocaleString("pt-BR")

function erroDe({ atual, conflito }: EmEdicao) {
  if (conflito?.motivo === "secao_alterada" && conflito.meu === undefined) return "Este texto ainda não foi salvo. Faça a escolha no aviso do topo."
  if (cabeNaSecao(atual)) return undefined
  return (
    <>
      <p role="alert">Use até 10.000 caracteres nesta seção.</p>
      <p>Agora são {contar(atual)}. O texto só é salvo dentro do limite.</p>
    </>
  )
}

function Salvamento({ secoes, novo, sessaoExpirada }: { secoes: SecoesEmEdicao; novo: boolean; sessaoExpirada: boolean }) {
  const estado = situacaoDosTextos(secoes)
  const horas = Object.values(secoes).flatMap(({ salvoEm }) => salvoEm?.getTime() ?? [])
  if (sessaoExpirada) return <SemSessao />

  if (novo && estado === "salvo") return <p>O texto é salvo enquanto você escreve.</p>
  return <SaveStatus estado={estado} salvoEm={horas.length > 0 ? new Date(Math.max(...horas)) : undefined} />
}

/** Lê o documento, leva a leitura à store e a relê ao voltar à aba. */
function useTexto(tipo: TipoDeTexto, travado: boolean) {
  const queryClient = useQueryClient()
  // Cada leitura é um objeto novo, mesmo igual à anterior: uma ignorada pode se repetir quando já pode entrar, até no mesmo milissegundo.
  const leitura = useLeitura(chaveDoTexto(tipo), () => lerTexto(tipo), repetirConsulta, { staleTime: 0, refetchOnWindowFocus: true, structuralSharing: false })
  const { data, dataUpdatedAt } = leitura

  // Na pausa só vale a leitura pedida depois dela: a anterior pode não ter o texto enviado.
  useEffect(() => {
    if (travado) void queryClient.invalidateQueries({ queryKey: chaveDoTexto(tipo) })
  }, [travado, queryClient, tipo])
  // Pela hora também: a resposta de uma gravação antiga mantém no cache a leitura mais nova, que então já pode entrar.
  useEffect(() => {
    if (!data) return
    if (!travado) receberLeitura(data, campoEmFoco())
    else if (!queryClient.getQueryState(chaveDoTexto(tipo))?.isInvalidated) receberEnviado(data)
  }, [data, dataUpdatedAt, travado, queryClient, tipo])

  return leitura
}

export function PreenchimentoDaApi({ tipo }: { tipo: TipoDeTexto }) {
  const queryClient = useQueryClient()
  const documentos = useDocumentos()
  const documento = useSituacaoDoTexto(tipo)
  const secoes = useTextosStore((s) => s.textos[tipo])
  const expirou = useTextosStore((s) => s.sessaoExpirada)
  const recusado = Object.values(secoes ?? {}).some(({ conflito }) => motivoDaPausa(conflito?.motivo))
  // Sem a situação, vale a recusa que o servidor já deu a uma gravação.
  const travado = documento ? !editavel(documento.situacao) : recusado
  const leitura = useTexto(tipo, travado)
  const comIa = useAssistente() !== undefined
  useEnvioAoSair(useCallback((keepalive) => salvarTextos(queryClient, { tipo, keepalive }), [queryClient, tipo]))

  const sessaoExpirada = leitura.error instanceof SessaoExpiradaError
  useSessaoExpirada(sessaoExpirada)

  const podeEscolher = recusado && documento !== undefined && editavel(documento.situacao)
  useEffect(() => {
    if (podeEscolher) retomarEscolhas(tipo)
  }, [podeEscolher, tipo])

  // Só a falha do primeiro carregamento troca a tela: uma releitura que falha não tira a pessoa da edição.
  if (!secoes) return <EsperaDaLeitura leitura={leitura} variante="startup" carregando="Carregando documento" falha="Não foi possível abrir este documento." />
  if (documentos.isPending) return <EsperaDaLeitura leitura={documentos} variante="startup" carregando="Carregando documento" falha="Não foi possível abrir este documento." />

  const novo = !leitura.data?.versao
  const semSituacao = travado ? "em-avaliacao" : novo ? "nao-iniciado" : "em-preenchimento"
  const campos = SECOES[tipo].map(({ campo }) => campo).filter((campo) => secoes[campo])
  const porCampo = <T,>(valor: (secao: EmEdicao) => T) => Object.fromEntries(campos.map((campo) => [campo, valor(secoes[campo])]))

  // Enquanto mostram o texto do colega, elas não recebem outro.
  const soLeitura = campos.filter((campo) => secoes[campo].conflito?.meu !== undefined)

  function mudar(campo: string, valor: string) {
    editarTexto(tipo, campo, valor)
    agendarTexto(queryClient, tipo, campo)
  }

  function aoSair(campo: string) {
    agendarTexto(queryClient, tipo, campo, 0)
    // O que chegou enquanto o campo estava em foco.
    const lido = queryClient.getQueryData<TextoAberto>(chaveDoTexto(tipo))
    if (lido && !travado) receberLeitura(lido)
  }

  return (
    <TelaPreenchimento
      tipo={tipo}
      situacao={documento?.situacao ?? semSituacao}
      prazo={documento?.prazo ?? null}
      valores={porCampo(({ atual }) => atual)}
      erros={porCampo(erroDe)}
      soLeitura={soLeitura}
      mudar={mudar}
      aoSair={aoSair}
      salvamento={<Salvamento secoes={secoes} novo={novo} sessaoExpirada={(expirou || sessaoExpirada) && textosPorSalvar().length > 0} />}
      avisos={<AvisoConflitoTexto tipo={tipo} secoes={secoes} />}
      sugerir={comIa ? (secao) => !soLeitura.includes(secao.campo) && <AssistenteDocumento tipo={tipo} secao={secao} /> : undefined}
    />
  )
}
