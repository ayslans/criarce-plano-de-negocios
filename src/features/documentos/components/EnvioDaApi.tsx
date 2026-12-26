"use client"

import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { enviarDocumento } from "@/features/documentos/cliente-documentos"
import { lerTexto } from "@/features/documentos/cliente-textos"
import { FaltaSalvar } from "@/features/documentos/components/FaltaSalvar"
import { TelaEnvio, type Candidato } from "@/features/documentos/components/TelaEnvio"
import { salvarTextos } from "@/features/documentos/salvar-textos"
import { faltasDoTexto, type TipoDeTexto } from "@/features/documentos/secoes"
import { CHAVE_DOCUMENTOS, useDocumentos } from "@/features/documentos/situacao"
import { editavel, nomesDocumento, type Documentos, type TipoDocumento } from "@/features/documentos/tipos"
import { CHAVE_AVANCO } from "@/features/jornada/avanco"
import { lerJornada } from "@/features/jornada/cliente-jornada"
import { clientePlanos, novaChave, repetirConsulta, type PlanoAberto } from "@/features/plano/cliente-planos"
import { faltasDoPlano } from "@/features/plano/completude"
import { salvarPlanos } from "@/features/plano/hooks"
import { resumoDoPlano } from "@/features/plano/secoes-salvaveis"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"
import { planosPorSalvar, usePlanStore } from "@/stores/usePlanStore"
import { textosPorSalvar, useTextosStore } from "@/stores/useTextosStore"

/** `versao`, a da leitura. Um texto que ninguém começou não tem uma. */
type Lido = Candidato & { versao?: string | null }

const doPlano = (plano: PlanoAberto): Lido => ({
  id: plano.id,
  nome: resumoDoPlano(plano).nome,
  href: `/planos/${plano.id}/capa`,
  faltas: faltasDoPlano(plano),
  versao: plano.versao,
})

async function lerDoTexto(tipo: TipoDeTexto): Promise<Lido> {
  const { versao, secoes } = await lerTexto(tipo)
  return { id: tipo, nome: nomesDocumento[tipo], href: `/documentos/${tipo}`, faltas: faltasDoTexto(tipo, secoes), versao }
}

/** O mentor lê o que está no servidor: o que falta gravar deste documento, nesta aba, vai antes da leitura. */
async function lerCandidatos(queryClient: QueryClient, tipo: TipoDocumento, planoId: string | null): Promise<Lido[]> {
  if (tipo !== "plano") {
    await salvarTextos(queryClient, { tipo })
    return [await lerDoTexto(tipo)]
  }
  await salvarPlanos(queryClient, planoId ?? undefined)
  const ids = planoId ? [planoId] : (await clientePlanos.listar()).map(({ id }) => id)
  return Promise.all(ids.map(async (id) => doPlano(await clientePlanos.obter(id))))
}

/** Com o plano da jornada já definido, os outros não entram no envio. */
const faltaSalvar = (tipo: TipoDocumento, planoId: string | null, planos: ReturnType<typeof usePlanStore.getState>, textos: ReturnType<typeof useTextosStore.getState>) =>
  tipo === "plano" ? planosPorSalvar(planos).some(({ plano }) => !planoId || plano.id === planoId) : textosPorSalvar(textos).some((texto) => texto.tipo === tipo)

/** Sem a leitura, que só ocorre com o documento aberto: basta o endereço da edição. */
function semLeitura(tipo: TipoDocumento, planoId: string | null): Candidato[] {
  if (tipo !== "plano") return [{ id: tipo, nome: "", href: `/documentos/${tipo}`, faltas: [] }]
  return planoId ? [{ id: planoId, nome: "", href: `/planos/${planoId}/capa`, faltas: [] }] : []
}

export function EnvioDaApi({ tipo }: { tipo: TipoDocumento }) {
  const queryClient = useQueryClient()
  const documentos = useDocumentos()
  const jornada = useLeitura(["jornada"], lerJornada)
  const documento = documentos.data?.documentos.find((lido) => lido.tipo === tipo)
  const planoId = documento?.planoId ?? null
  const aberto = Boolean(documento && editavel(documento.situacao) && !documento.impedimento)
  // O texto que não pôde ser salvo pede uma ação da pessoa: repetir sozinho só adiaria o aviso.
  const repetirLeitura = (falhas: number, erro: Error) => !faltaSalvar(tipo, planoId, usePlanStore.getState(), useTextosStore.getState()) && repetirConsulta(falhas, erro)
  // Lidos de novo a cada abertura, e só nela: a versão enviada precisa ser a do texto que a pessoa teve a chance de conferir.
  const candidatos = useLeitura(["envio", tipo, planoId], () => lerCandidatos(queryClient, tipo, planoId), repetirLeitura, {
    enabled: aberto,
    gcTime: 0,
    refetchOnReconnect: false,
  })
  const pedido = useRef<{ corpo: string; chave: string }>(undefined)
  const porSalvar = faltaSalvar(tipo, planoId, usePlanStore(), useTextosStore())

  if (!documento) return <EsperaDaLeitura leitura={documentos} variante="startup" falha="Não foi possível carregar a situação do documento." />
  if (!jornada.data) return <EsperaDaLeitura leitura={jornada} variante="startup" falha="Não foi possível carregar sua jornada." />
  if (aberto && !candidatos.data) {
    if (candidatos.error && !(candidatos.error instanceof SessaoExpiradaError) && porSalvar)
      return <FaltaSalvar texto="O envio usa o texto salvo. Resolva o que falta e volte para enviar." leitura={candidatos} />
    return <EsperaDaLeitura leitura={candidatos} variante="startup" falha={`Não foi possível carregar o seu ${nomesDocumento[tipo]}.`} />
  }

  async function enviar(id: string) {
    const versao = candidatos.data?.find((lido) => lido.id === id)?.versao
    if (!versao) throw new Error("Leitura sem versão")
    // A mesma chave até haver uma resposta definitiva: o envio sem resposta pode ter dado certo.
    const corpo = `${id} ${versao}`
    const { chave } = (pedido.current = pedido.current?.corpo === corpo ? pedido.current : { corpo, chave: novaChave() })
    try {
      const enviado = await enviarDocumento(tipo, tipo === "plano" ? { planoId: id, versao } : { versao }, chave)
      // Com novos ajustes e a tela ainda aberta, o mesmo texto é outro envio.
      pedido.current = undefined
      // Uma releitura pedida antes do envio traria a situação antiga de volta.
      await queryClient.cancelQueries({ queryKey: CHAVE_DOCUMENTOS })
      queryClient.setQueryData<Documentos>(CHAVE_DOCUMENTOS, (lidos) => lidos && { ...lidos, documentos: lidos.documentos.map((d) => (d.tipo === enviado.tipo ? enviado : d)) })
      // O mapa não pode abrir pedindo que a pessoa continue o que acabou de enviar.
      void queryClient.invalidateQueries({ queryKey: CHAVE_AVANCO, refetchType: "all" })
    } catch (erro) {
      if (!(erro instanceof RecusaError)) throw erro
      pedido.current = undefined
      const doTexto = erro.motivo === "documento_alterado" || erro.motivo === "documento_incompleto"
      await (doTexto ? candidatos.refetch() : documentos.refetch())
      throw erro
    }
  }

  const { perfil } = jornada.data.jornada ?? {}
  return (
    <TelaEnvio
      {...documento}
      nome={perfil?.nome ?? jornada.data.nomeSugerido}
      planos={candidatos.data ?? semLeitura(tipo, planoId)}
      avisoPorEmail={documentos.data!.avisoPorEmail}
      enviar={enviar}
    />
  )
}
