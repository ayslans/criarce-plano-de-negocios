"use client"

import { hashKey, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import { salvarTextos } from "@/features/documentos/salvar-textos"
import { pausar, usePausado, useSituacaoDoPlano } from "@/features/documentos/situacao"
import { editavel } from "@/features/documentos/tipos"
import {
  ATRASO_AUTOSAVE_MS,
  clientePlanos,
  ConflitoError,
  documentoDaVersao,
  GravacaoSuperadaError,
  motivoDaPausa,
  PlanoNaoEncontradoError,
  repetirConsulta,
  TextoNaoSalvoError,
  versaoPosterior,
  type PlanoAberto,
} from "@/features/plano/cliente-planos"
import { salvarListas } from "@/features/lista/salvar-lista"
import { calcularProgresso } from "@/features/plano/progresso"
import { schemasSalvaveis } from "@/features/plano/secoes-salvaveis"
import { SessaoExpiradaError } from "@/lib/api"
import type { ChaveSalvavel } from "@/lib/etapas"
import { lerPendencias } from "@/stores/pendencias"
import { planosPorSalvar, usePlanStore } from "@/stores/usePlanStore"
import { useSalvarTela } from "@/stores/useSalvarTela"

const SECOES = Object.keys(schemasSalvaveis) as ChaveSalvavel[]

/** Quem está em um formulário ou diálogo não vê o conteúdo mudar sob o cursor. */
const pessoaOcupada = () => Boolean(document.activeElement?.closest("input, textarea, select, form, [role=dialog]"))

/** Texto relido só entra na tela com tudo salvo e sem ninguém digitando. Fora disso, espera a próxima leitura. */
function receberLeitura(lido: PlanoAberto) {
  const { plano, dirty, bases, rascunhoInvalido, hidratar } = usePlanStore.getState()
  if (plano?.id !== lido.id) return hidratar(lido)
  const { versao } = lido
  if (!versao || dirty.size > 0 || rascunhoInvalido || pessoaOcupada()) return
  // Leitura pedida antes de uma gravação e recebida depois dela: a tela já está à frente.
  if (Object.values(bases).some((base) => versaoPosterior(base, versao))) return
  if (SECOES.some((secao) => hashKey([lido[secao]]) !== hashKey([plano[secao]]))) hidratar(lido)
}

/** Na pausa ninguém digita: o que estava no campo em foco vai para a store, e a tela passa ao texto enviado. */
function receberEnviado(lido: PlanoAberto) {
  if (usePlanStore.getState().plano?.id !== lido.id) return usePlanStore.getState().hidratar(lido)
  gravarCampoEmFoco()
  // Só o formulário tem um valor fora do schema: refazer a tela o perderia.
  if (lido.versao && !usePlanStore.getState().rascunhoInvalido) usePlanStore.getState().mostrarEnviado(lido)
}

/** Relê o plano. As seções por salvar seguem na base antiga, e por isso conservam as chaves pendentes, menos a que será refeita. */
const reler = (id: string, refeita?: ChaveSalvavel) => {
  const { plano, dirty, guardados } = usePlanStore.getState()
  const porSalvar = plano?.id === id ? dirty : guardados[id]?.dirty
  return clientePlanos.obter(id, [...(porSalvar ?? [])].filter((secao) => secao !== refeita))
}

export function usePlano(id: string) {
  // Cada leitura é um objeto novo: uma igual à anterior, no mesmo milissegundo, não mudaria nem o dado nem a hora.
  const consulta = useQuery({ queryKey: ["plan", id], queryFn: () => reler(id), retry: repetirConsulta, structuralSharing: false })
  const { data, dataUpdatedAt } = consulta
  const queryClient = useQueryClient()
  const pausado = usePausado(id)
  const situacao = useSituacaoDoPlano(id)?.situacao
  const recusado = usePlanStore((s) => s.plano?.id === id && Object.values(s.conflitos).some(({ motivo }) => motivoDaPausa(motivo)))
  const rascunhoInvalido = usePlanStore((s) => s.rascunhoInvalido)

  // O texto por salvar volta sem esperar a leitura, que falha para quem saiu da equipe.
  useEffect(() => {
    const { guardados, hidratar } = usePlanStore.getState()
    const guardado = guardados[id]
    if (guardado?.plano && guardado.dirty.size > 0) hidratar(guardado.plano)
  }, [id])

  // Pela hora, e não só pelo dado: uma leitura ignorada pode se repetir igual quando a pessoa já parou de digitar.
  // Na pausa só vale a leitura pedida depois dela: a anterior pode não ter o texto enviado.
  useEffect(() => {
    if (pausado) void queryClient.invalidateQueries({ queryKey: ["plan", id] }, { cancelRefetch: false })
  }, [pausado, queryClient, id])
  useEffect(() => {
    if (!data) return
    if (!pausado) receberLeitura(data)
    else if (!queryClient.getQueryState(["plan", id])?.isInvalidated) receberEnviado(data)
  }, [data, dataUpdatedAt, pausado, rascunhoInvalido, queryClient, id])

  useEffect(() => {
    if (recusado && situacao && editavel(situacao)) usePlanStore.getState().retomarEscolhas()
  }, [recusado, situacao])

  return consulta
}

// A resposta repetida de um reenvio traz a versão daquela gravação: não pode apagar o que foi salvo depois.
// Sem entrada no cache não há como comparar, e a próxima abertura consulta o servidor.
const guardarResposta = (queryClient: QueryClient, id: string, salvo: PlanoAberto) =>
  queryClient.setQueryData<PlanoAberto>(["plan", id], (atual) => (atual && salvo.atualizadoEm < atual.atualizadoEm ? atual : atual && salvo))

type EstadoPlano = ReturnType<typeof usePlanStore.getState>
type Envio = { id: string; secao: ChaveSalvavel; dados: unknown; base?: string; keepalive?: boolean }

/** O texto e a base saem juntos da store: uma base mais nova faria o servidor aceitar um texto antigo. */
const envioDe = ({ plano, bases }: Pick<EstadoPlano, "plano" | "bases">, secao: ChaveSalvavel): Envio => ({
  id: plano!.id,
  secao,
  dados: plano![secao],
  base: bases[secao],
})

/** Tudo o que falta gravar em um plano, menos o que espera uma escolha. */
const enviosDe = (aberto: Pick<EstadoPlano, "plano" | "bases" | "dirty" | "conflitos">): Envio[] =>
  [...aberto.dirty].filter((secao) => !aberto.conflitos[secao]).map((secao) => envioDe(aberto, secao))

function registrarRecusa(queryClient: QueryClient, id: string, secao: ChaveSalvavel, { motivo }: ConflitoError, base?: string) {
  usePlanStore.getState().marcarConflito(id, secao, motivo, base)
  if (motivoDaPausa(motivo)) pausar(queryClient, "plano", motivo, id)
}

/** Toda gravação de seção passa por aqui. A recusa por conflito fica registrada na store. */
async function gravarSecao(queryClient: QueryClient, { id, secao, dados, base, keepalive }: Envio): Promise<void> {
  try {
    const salvo = await clientePlanos.salvarSecao(id, secao, dados, { keepalive, base })
    guardarResposta(queryClient, id, salvo)
    usePlanStore.getState().marcarSalvo(id, secao, { dados, base, versao: salvo.versao })
  } catch (erro) {
    if (erro instanceof ConflitoError) registrarRecusa(queryClient, id, secao, erro, base)
    throw erro
  }
}

// Superada, a versão nova confirma o texto. Recusada, a store já sabe se há o que escolher ou se a resposta chegou tarde.
const semFalha = (erro: unknown) => erro instanceof GravacaoSuperadaError || erro instanceof ConflitoError

export class RascunhoInvalidoError extends Error {}

/** Grava o que ainda está sujo, também em planos, documentos e listas deixados antes, e só resolve com tudo confirmado. Para antes de encerrar a sessão. */
export async function salvarPendentes(queryClient: QueryClient): Promise<void> {
  // Valor fora do schema nunca chegou à store: sair agora o perderia.
  if (usePlanStore.getState().rascunhoInvalido) throw new RascunhoInvalidoError("Há um valor inválido na tela")
  // Todos até o fim: a falha de um não deixa os outros sem gravar.
  const resultados = await Promise.allSettled([salvarPlanos(queryClient), salvarTextos(queryClient), salvarListas()])
  const falha = resultados.find((resultado) => resultado.status === "rejected")
  if (falha) throw falha.reason
}

/** Com `id`, só esse plano. */
export async function salvarPlanos(queryClient: QueryClient, id?: string): Promise<void> {
  // Repete enquanto houver edição feita durante o envio.
  for (;;) {
    const abertos = planosPorSalvar(usePlanStore.getState()).filter(({ plano }) => !id || plano.id === id)
    if (abertos.length === 0) return
    const envios = abertos.flatMap(enviosDe)
    // O que resta espera por uma escolha: sair agora o perderia.
    if (envios.length === 0) throw new Error("Há seções em conflito")
    // Espera todos: a mensagem de falha nomeia os planos que continuam por salvar.
    const resultados = await Promise.allSettled(
      envios.map((envio) =>
        gravarSecao(queryClient, envio).catch((erro) => {
          // A seção segue dirty, e a próxima volta confirma a versão nova ou para no conflito.
          if (semFalha(erro)) return
          usePlanStore.getState().marcarErro(envio.id)
          throw erro
        }),
      ),
    )
    const falha = resultados.find((resultado) => resultado.status === "rejected")
    if (falha) throw falha.reason
  }
}

/** Entrar em uma equipe ou sair dela muda a conta usada: o que falta salvar vai antes, ou a troca não segue. */
export async function salvarAntesDeTrocar(queryClient: QueryClient): Promise<void> {
  try {
    await salvarPendentes(queryClient)
  } catch (erro) {
    const pendencias = lerPendencias()
    if (erro instanceof SessaoExpiradaError || pendencias.length === 0) throw erro
    const [{ href, em }] = pendencias
    const nomes = new Intl.ListFormat("pt-BR").format(pendencias.map(({ nome }) => nome))
    throw new TextoNaoSalvoError(
      `Não foi possível salvar suas alterações em ${nomes}, e por isso nada foi mudado. Abra o ${em}, resolva o que falta e tente novamente.`,
      href,
      em,
    )
  }
}

/**
 * O formulário só grava na store quando o campo perde o foco, e recarregar a página não tira o foco dele.
 * O evento percorre o mesmo caminho da saída normal do campo, inclusive a conversão dos numéricos, sem mover o cursor.
 */
export const gravarCampoEmFoco = () => {
  const campo = document.activeElement
  if (campo?.matches("input, textarea, select")) campo.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
}

export function useAutosave(id: string) {
  const queryClient = useQueryClient()
  const { mutateAsync } = useMutation({
    mutationFn: (envio: Envio) => gravarSecao(queryClient, envio),
  })

  useEffect(() => {
    const timers = new Map<ChaveSalvavel, ReturnType<typeof setTimeout>>()
    const emVoo = new Set<ChaveSalvavel>()

    const agendar = (secao: ChaveSalvavel) => {
      clearTimeout(timers.get(secao))
      timers.set(secao, setTimeout(() => void enviar(secao), ATRASO_AUTOSAVE_MS))
    }

    const enviar = async (secao: ChaveSalvavel) => {
      timers.delete(secao)
      const estado = usePlanStore.getState()
      if (estado.plano?.id !== id || !estado.dirty.has(secao) || estado.conflitos[secao] || emVoo.has(secao)) return
      emVoo.add(secao)
      estado.marcarSalvando()
      try {
        await mutateAsync(envioDe(estado, secao))
        // Edição durante o envio: a seção segue dirty e é reenviada com o valor novo.
        if (usePlanStore.getState().dirty.has(secao)) agendar(secao)
      } catch (erro) {
        // Superada: se a versão nova também falhar, a seção segue dirty e é reenviada.
        if (semFalha(erro)) agendar(secao)
        else estado.marcarErro(id)
      } finally {
        emVoo.delete(secao)
      }
    }

    /** Envia já as seções sujas, menos as que esperam uma escolha. keepalive só ao fechar ou ocultar a aba: corpos acima de 64 KB são recusados com ele. */
    const descarregar = (keepalive: boolean) => {
      const estado = usePlanStore.getState()
      if (estado.plano?.id !== id) return
      const envios = enviosDe(estado)
      if (envios.length > 0) estado.marcarSalvando()
      envios.forEach((envio) =>
        gravarSecao(queryClient, { ...envio, keepalive }).catch((erro) => erro instanceof GravacaoSuperadaError || estado.marcarErro(id)),
      )
    }

    // A confirmação em qualquer tela é de `Providers`. Esta acrescenta o que ainda está no formulário.
    // O campo em foco é gravado aqui, e não em um ouvinte do formulário: os filhos montam depois, e o deles rodaria após o envio.
    // Os timers seguem ativos: se a página continuar aberta e o envio falhar, o autosave tenta de novo.
    const antesDeFechar = (evento: BeforeUnloadEvent) => {
      gravarCampoEmFoco()
      const { plano, dirty, rascunhoInvalido } = usePlanStore.getState()
      if (plano?.id !== id || (dirty.size === 0 && !rascunhoInvalido)) return
      descarregar(true)
      evento.preventDefault()
    }
    // No celular, a aba oculta pode ser encerrada sem beforeunload.
    const aoOcultar = () => {
      if (document.visibilityState !== "hidden") return
      gravarCampoEmFoco()
      descarregar(true)
    }
    window.addEventListener("beforeunload", antesDeFechar)
    document.addEventListener("visibilitychange", aoOcultar)

    const cancelar = usePlanStore.subscribe((estado, anterior) => {
      if (estado.plano?.id !== id) return
      estado.dirty.forEach((secao) => {
        if (estado.plano?.[secao] !== anterior.plano?.[secao]) agendar(secao)
      })
    })

    // Reabrindo o plano: o que ficou sem salvar (sessão expirada, falha de rede) é reenviado sem esperar nova edição.
    const aberto = usePlanStore.getState()
    if (aberto.plano?.id === id) aberto.dirty.forEach(agendar)

    return () => {
      cancelar()
      timers.forEach(clearTimeout)
      window.removeEventListener("beforeunload", antesDeFechar)
      document.removeEventListener("visibilitychange", aoOcultar)
      descarregar(false)
    }
  }, [id, mutateAsync, queryClient])
}

/** Só vale para a escolha pedida: a pessoa pode ter trocado de plano, ou já resolvido, enquanto a leitura vinha. */
const aindaEmConflito = (id: string, secao: ChaveSalvavel) => {
  const { plano, conflitos } = usePlanStore.getState()
  return plano?.id === id && conflitos[secao]?.motivo === "secao_alterada" && conflitos[secao].meu === undefined
}

/** Uma gravação como as outras: se falhar, o texto segue na tela como não salvo. */
function gravarAgora(queryClient: QueryClient, id: string, secao: ChaveSalvavel) {
  const { marcarSalvando, marcarErro } = usePlanStore.getState()
  marcarSalvando()
  gravarSecao(queryClient, envioDe(usePlanStore.getState(), secao)).catch((erro) => semFalha(erro) || marcarErro(id))
}

/**
 * A leitura trouxe outro documento, ou nenhum. Só o servidor sabe se o texto ainda pode ir para lá:
 * reenvia a seção com a base que ela já tinha. Devolve se ainda há uma escolha a fazer.
 */
async function reenviarComBaseAntiga(queryClient: QueryClient, id: string, secao: ChaveSalvavel): Promise<boolean> {
  const { dados, base } = envioDe(usePlanStore.getState(), secao)
  try {
    const salvo = await clientePlanos.salvarSecao(id, secao, dados, { base })
    guardarResposta(queryClient, id, salvo)
    if (!aindaEmConflito(id, secao)) return false
    const { manterMeu, marcarSalvo } = usePlanStore.getState()
    manterMeu(secao, salvo.versao)
    marcarSalvo(id, secao, { dados, base: salvo.versao, versao: salvo.versao })
    // Editada durante o reenvio: o autosave a ignorou por estar em conflito.
    if (usePlanStore.getState().dirty.has(secao)) gravarAgora(queryClient, id, secao)
    return false
  } catch (erro) {
    if (!(erro instanceof ConflitoError)) throw erro
    // O documento é o da pessoa, agora na equipe.
    if (erro.motivo === "secao_alterada") return aindaEmConflito(id, secao)
    registrarRecusa(queryClient, id, secao, erro, base)
    return false
  }
}

/** Lê o texto salvo da seção em conflito. Devolve `undefined` se não há mais o que fazer com ele. */
async function lerSalvo(queryClient: QueryClient, id: string, secao: ChaveSalvavel): Promise<PlanoAberto | undefined> {
  const lido = await reler(id, secao).catch((erro) => {
    if (erro instanceof PlanoNaoEncontradoError) return undefined
    throw erro
  })
  if (lido && !lido.versao) throw new Error("Resposta sem Plano-Versao")
  if (!aindaEmConflito(id, secao)) return
  const mesmoDocumento = documentoDaVersao(lido?.versao) === documentoDaVersao(usePlanStore.getState().bases[secao])
  if (!mesmoDocumento && !(await reenviarComBaseAntiga(queryClient, id, secao))) return
  if (!lido) throw new PlanoNaoEncontradoError("Não há texto salvo a mostrar")
  guardarResposta(queryClient, id, lido)
  return lido
}
/** "Ver o texto do colega": guarda o da pessoa, com o que estiver no formulário, e mostra o que está salvo. */
export async function verTextoSalvo(queryClient: QueryClient, id: string, secao: ChaveSalvavel): Promise<void> {
  const lido = await lerSalvo(queryClient, id, secao)
  if (!lido) return
  gravarCampoEmFoco()
  const { formulario } = useSalvarTela.getState()
  const rascunho = formulario?.secao === secao ? { tela: window.location.pathname, valores: formulario.lerValores() } : undefined
  usePlanStore.getState().mostrarSalvo(secao, lido, rascunho)
}

/** "Manter o meu": grava o texto da pessoa sobre a versão que acabou de ler. */
export async function manterMeuTexto(queryClient: QueryClient, id: string, secao: ChaveSalvavel): Promise<void> {
  const lido = await lerSalvo(queryClient, id, secao)
  if (!lido) return
  usePlanStore.getState().manterMeu(secao, lido.versao)
  gravarAgora(queryClient, id, secao)
}

export const voltarAoMeuTexto = (secao: ChaveSalvavel) =>
  usePlanStore.getState().voltarAoMeu(secao, useSalvarTela.getState().formulario?.secao === secao)

export function useProgresso(): Record<number, number> {
  const plano = usePlanStore((s) => s.plano)
  return useMemo(() => (plano ? calcularProgresso(plano) : {}), [plano])
}
