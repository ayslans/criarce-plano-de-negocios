import { create } from "zustand"
import type { EnvioDeTexto, TextoAberto } from "@/features/documentos/cliente-textos"
import type { TipoDeTexto } from "@/features/documentos/secoes"
import { textoSchema } from "@/features/documentos/textos"
import { motivoDaPausa, versaoPosterior, type ConflitoError } from "@/features/plano/cliente-planos"
import type { EstadoSalvamento } from "@/stores/usePlanStore"

export type EmEdicao = {
  /** O último texto confirmado pelo servidor, lido na versão `base`. Nula: o documento ainda não existia. */
  salvo: string
  atual: string
  base: string | null
  estado: EstadoSalvamento
  salvoEm?: Date
  /** Sem resposta definitiva. É repetido igual, com a mesma chave, antes de sair um texto mais novo. */
  envio?: EnvioDeTexto
  /** `meu` guarda o texto da pessoa enquanto a tela mostra o que está salvo. */
  conflito?: { motivo: ConflitoError["motivo"]; meu?: string }
}

export type SecoesEmEdicao = Record<string, EmEdicao>
type TextosState = { textos: Partial<Record<TipoDeTexto, SecoesEmEdicao>>; sessaoExpirada: boolean }

/** Os textos dos dois documentos. Quem os grava é `salvar-textos.ts`. */
export const useTextosStore = create<TextosState>(() => ({ textos: {}, sessaoExpirada: false }))

export const secaoEmEdicao = (tipo: TipoDeTexto, campo: string) => useTextosStore.getState().textos[tipo]?.[campo]

const mudarTexto = (tipo: TipoDeTexto, secoes: SecoesEmEdicao | undefined) => useTextosStore.setState(({ textos }) => ({ textos: { ...textos, [tipo]: secoes } }))

/** Resposta que chega depois de o documento ser esquecido não o traz de volta. */
export function mudarSecao(tipo: TipoDeTexto, campo: string, mudar: (secao: EmEdicao) => Partial<EmEdicao>) {
  const secoes = useTextosStore.getState().textos[tipo]
  if (secoes?.[campo]) mudarTexto(tipo, { ...secoes, [campo]: { ...secoes[campo], ...mudar(secoes[campo]) } })
}

const mudarTodas = (tipo: TipoDeTexto, mudar: (secao: EmEdicao, campo: string) => EmEdicao) => {
  const secoes = useTextosStore.getState().textos[tipo]
  if (secoes) mudarTexto(tipo, Object.fromEntries(Object.entries(secoes).map(([campo, secao]) => [campo, mudar(secao, campo)])))
}

export const cabeNaSecao = (texto: string) => textoSchema.safeParse(texto).success

/** O texto só existe nesta aba, ou ainda não se sabe se chegou ao servidor. */
export const porSalvar = ({ salvo, atual, envio, conflito }: EmEdicao) => atual !== salvo || envio !== undefined || conflito?.meu !== undefined

export function editarTexto(tipo: TipoDeTexto, campo: string, atual: string) {
  mudarSecao(tipo, campo, (secao) => {
    if (!cabeNaSecao(atual)) return { atual, estado: "erro" }
    if (secao.estado === "salvando") return { atual }
    return { atual, estado: porSalvar({ ...secao, atual }) ? "pendente" : "salvo" }
  })
}

const lida = (texto: string, base: string | null): EmEdicao => ({ salvo: texto, atual: texto, base, estado: "salvo" })

/** O texto relido só entra nas seções salvas e sem foco. As outras esperam a próxima leitura. */
export function receberLeitura({ tipo, versao, secoes }: TextoAberto, emFoco?: string) {
  const anteriores = useTextosStore.getState().textos[tipo]
  const receber = ([campo, texto]: [string, string]): [string, EmEdicao] => {
    const secao = anteriores?.[campo]
    if (!secao) return [campo, lida(texto, versao)]
    // Leitura pedida antes de uma gravação e recebida depois dela: a tela já está à frente.
    const atrasada = versao !== null && secao.base !== null && versaoPosterior(secao.base, versao)
    return [campo, porSalvar(secao) || secao.conflito || campo === emFoco || atrasada ? secao : { ...lida(texto, versao), salvoEm: secao.salvoEm }]
  }
  mudarTexto(tipo, Object.fromEntries(Object.entries(secoes).map(receber)))
}

/** Na pausa, a tela mostra o texto enviado, e o que não chegou a ser salvo fica à parte, para copiar. */
export function receberEnviado({ tipo, versao, secoes }: TextoAberto) {
  if (!useTextosStore.getState().textos[tipo]) return receberLeitura({ tipo, versao, secoes, atualizadoEm: null })
  mudarTodas(tipo, (secao, campo) => {
    const enviado = lida(secoes[campo], versao)
    const meu = secao.conflito?.meu ?? (porSalvar(secao) ? secao.atual : undefined)
    return meu === undefined || meu === enviado.salvo ? enviado : { ...enviado, estado: "erro", conflito: { motivo: "documento_em_avaliacao", meu } }
  })
}

/** A edição voltou: o texto que ficou à parte passa a ser uma escolha, como o de uma seção alterada. */
export const retomarEscolhas = (tipo: TipoDeTexto) =>
  mudarTodas(tipo, (secao) => (motivoDaPausa(secao.conflito?.motivo) ? { ...secao, conflito: { ...secao.conflito, motivo: "secao_alterada" } } : secao))

export const esquecerTexto = (tipo: TipoDeTexto) => mudarTexto(tipo, undefined)

export const descartarTextos = () => useTextosStore.setState(useTextosStore.getInitialState())

type Estado = Pick<TextosState, "textos">
const tiposAbertos = ({ textos }: Estado) => (Object.entries(textos) as [TipoDeTexto, SecoesEmEdicao | undefined][]).map(([tipo, secoes]) => ({ tipo, secoes: secoes ?? {} }))

export const textosPorSalvar = (estado: Estado = useTextosStore.getState()): { tipo: TipoDeTexto; campo: string }[] =>
  tiposAbertos(estado).flatMap(({ tipo, secoes }) =>
    Object.entries(secoes)
      .filter(([, secao]) => porSalvar(secao))
      .map(([campo]) => ({ tipo, campo })),
  )

/** A conta usada mudou: do que foi lido na anterior, só fica o que a pessoa ainda pode precisar copiar. */
export const esquecerTextosSalvos = () => {
  const mantidos = new Set(textosPorSalvar().map(({ tipo }) => tipo))
  useTextosStore.setState(({ textos }) => ({ textos: Object.fromEntries(Object.entries(textos).filter(([tipo]) => mantidos.has(tipo as TipoDeTexto))) }))
}

/** De todas as seções, a situação que mais pede atenção. */
export function situacaoDosTextos(secoes: SecoesEmEdicao): EstadoSalvamento {
  const todas = Object.values(secoes)
  const motivos = todas.flatMap(({ conflito }) => conflito?.motivo ?? [])
  if (motivos.includes("secao_alterada") && !motivos.includes("fora_da_equipe")) return "conflito"
  if (motivos.length > 0) return "erro"
  return (["erro", "salvando", "pendente"] as const).find((estado) => todas.some((secao) => secao.estado === estado)) ?? "salvo"
}
