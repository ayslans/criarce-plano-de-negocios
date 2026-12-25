"use client"

import { hashKey, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import {
  clientePlanos,
  ConflitoError,
  documentoDaVersao,
  GravacaoSuperadaError,
  repetirConsulta,
  versaoPosterior,
  type PlanoAberto,
} from "@/features/plano/cliente-planos"
import { calcularProgresso } from "@/features/plano/progresso"
import { schemasSalvaveis } from "@/features/plano/secoes-salvaveis"
import type { ChaveSalvavel } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"
import { useSalvarTela } from "@/stores/useSalvarTela"

export const ATRASO_AUTOSAVE_MS = 800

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

/** Relê o plano. As seções por salvar seguem na base antiga, e por isso conservam as chaves pendentes, menos a que será refeita. */
const reler = (id: string, refeita?: ChaveSalvavel) => {
  const { plano, dirty, guardados } = usePlanStore.getState()
  const porSalvar = plano?.id === id ? dirty : guardados[id]?.dirty
  return clientePlanos.obter(id, [...(porSalvar ?? [])].filter((secao) => secao !== refeita))
}

export function usePlano(id: string) {
  const consulta = useQuery({ queryKey: ["plan", id], queryFn: () => reler(id), retry: repetirConsulta })
  const { data } = consulta

  useEffect(() => {
    if (data) receberLeitura(data)
  }, [data])

  return consulta
}

// A resposta repetida de um reenvio traz a versão daquela gravação: não pode apagar o que foi salvo depois.
// Sem entrada no cache não há como comparar, e a próxima abertura consulta o servidor.
const guardarResposta = (queryClient: QueryClient, id: string, salvo: PlanoAberto) =>
  queryClient.setQueryData<PlanoAberto>(["plan", id], (atual) => (atual && salvo.atualizadoEm < atual.atualizadoEm ? atual : atual && salvo))

type Envio = { id: string; secao: ChaveSalvavel; dados: unknown; base?: string; keepalive?: boolean }

/** O texto e a base saem juntos da store: uma base mais nova faria o servidor aceitar um texto antigo. */
const envioDe = ({ plano, bases }: Pick<ReturnType<typeof usePlanStore.getState>, "plano" | "bases">, secao: ChaveSalvavel): Envio => ({
  id: plano!.id,
  secao,
  dados: plano![secao],
  base: bases[secao],
})

/** Toda gravação de seção passa por aqui. A recusa por conflito fica registrada na store. */
async function gravarSecao(queryClient: QueryClient, { id, secao, dados, base, keepalive }: Envio): Promise<void> {
  try {
    const salvo = await clientePlanos.salvarSecao(id, secao, dados, { keepalive, base })
    guardarResposta(queryClient, id, salvo)
    usePlanStore.getState().marcarSalvo(id, secao, { dados, base, versao: salvo.versao })
  } catch (erro) {
    if (erro instanceof ConflitoError) usePlanStore.getState().marcarConflito(id, secao, erro.motivo, base)
    throw erro
  }
}

// Superada, a versão nova confirma o texto. Recusada, a store já sabe se há o que escolher ou se a resposta chegou tarde.
const semFalha = (erro: unknown) => erro instanceof GravacaoSuperadaError || erro instanceof ConflitoError

export class RascunhoInvalidoError extends Error {}

/** Grava o que ainda está sujo, também em planos deixados antes, e só resolve com tudo confirmado. Para antes de encerrar a sessão. */
export async function salvarPendentes(queryClient: QueryClient): Promise<void> {
  // Valor fora do schema nunca chegou à store: sair agora o perderia.
  if (usePlanStore.getState().rascunhoInvalido) throw new RascunhoInvalidoError("Há um valor inválido na tela")
  // Repete enquanto houver edição feita durante o envio.
  for (;;) {
    const estado = usePlanStore.getState()
    const abertos = [estado, ...Object.values(estado.guardados)].filter(({ plano, dirty }) => plano && dirty.size > 0)
    if (abertos.length === 0) return
    const [conflito] = abertos.flatMap(({ conflitos }) => Object.values(conflitos))
    // O texto espera por uma escolha: sair agora o perderia.
    if (conflito) throw new Error(`Seção em conflito: ${conflito.motivo}`)
    await Promise.all(
      abertos.flatMap((aberto) =>
        [...aberto.dirty].map((secao) =>
          gravarSecao(queryClient, envioDe(aberto, secao)).catch((erro) => {
            // A seção segue dirty, e a próxima volta confirma a versão nova ou para no conflito.
            if (!semFalha(erro)) throw erro
          }),
        ),
      ),
    ).catch((erro) => {
      estado.marcarErro()
      throw erro
    })
  }
}
/**
 * O formulário só grava na store quando o campo perde o foco, e recarregar a página não tira o foco dele.
 * O evento percorre o mesmo caminho da saída normal do campo, inclusive a conversão dos numéricos, sem mover o cursor.
 */
const gravarCampoEmFoco = () => {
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
        else estado.marcarErro()
      } finally {
        emVoo.delete(secao)
      }
    }

    /** Envia já as seções sujas, menos as que esperam uma escolha. keepalive só ao fechar ou ocultar a aba: corpos acima de 64 KB são recusados com ele. */
    const descarregar = (keepalive: boolean) => {
      const estado = usePlanStore.getState()
      if (estado.plano?.id !== id) return
      estado.dirty.forEach((secao) => {
        if (!estado.conflitos[secao]) gravarSecao(queryClient, { ...envioDe(estado, secao), keepalive }).catch(() => undefined)
      })
    }

    // O campo em foco é gravado aqui, e não em um ouvinte do formulário: os filhos montam depois, e o deles rodaria após o envio.
    // Os timers seguem ativos: se a página continuar aberta e o envio falhar, o autosave tenta de novo.
    const antesDeFechar = (evento: BeforeUnloadEvent) => {
      gravarCampoEmFoco()
      const { plano, dirty, rascunhoInvalido, guardados } = usePlanStore.getState()
      const porSalvar = dirty.size > 0 || Object.values(guardados).some((outro) => outro.dirty.size > 0)
      if (plano?.id !== id || (!porSalvar && !rascunhoInvalido)) return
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

/** Lê o texto salvo da seção em conflito. Devolve `undefined` se não há mais o que fazer com ele. */
async function lerSalvo(queryClient: QueryClient, id: string, secao: ChaveSalvavel): Promise<(PlanoAberto & { versao: string }) | undefined> {
  const lido = await reler(id, secao)
  const { versao } = lido
  if (!versao) throw new Error("Resposta sem Plano-Versao")
  if (!aindaEmConflito(id, secao)) return
  const { bases, marcarConflito } = usePlanStore.getState()
  if (documentoDaVersao(versao) !== documentoDaVersao(bases[secao])) {
    marcarConflito(id, secao, "outro_documento", bases[secao])
    return
  }
  guardarResposta(queryClient, id, lido)
  return { ...lido, versao }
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
  const { manterMeu, marcarSalvando, marcarErro } = usePlanStore.getState()
  manterMeu(secao, lido.versao)
  marcarSalvando()
  // Daqui em diante é uma gravação como as outras: se falhar, o texto segue na tela como não salvo.
  gravarSecao(queryClient, envioDe(usePlanStore.getState(), secao)).catch((erro) => semFalha(erro) || marcarErro())
}

export const voltarAoMeuTexto = (secao: ChaveSalvavel) =>
  usePlanStore.getState().voltarAoMeu(secao, useSalvarTela.getState().formulario?.secao === secao)

export function useProgresso(): Record<number, number> {
  const plano = usePlanStore((s) => s.plano)
  return useMemo(() => (plano ? calcularProgresso(plano) : {}), [plano])
}
