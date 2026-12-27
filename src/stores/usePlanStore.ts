import { hashKey } from "@tanstack/react-query"
import { create } from "zustand"
import { ZodError } from "zod"
import { calcularPlano, type ResultadoPlano } from "@/engine"
import { motivoDaPausa, versaoPosterior, type ConflitoError, type PlanoAberto } from "@/features/plano/cliente-planos"
import { schemasSalvaveis } from "@/features/plano/secoes-salvaveis"
import type { ChaveSalvavel } from "@/lib/etapas"
import { travaPlano } from "@/stores/trava-plano"
import type { BusinessPlan } from "@/types/business-plan"

export type EstadoSalvamento = "salvo" | "salvando" | "erro" | "pendente" | "conflito"

/** Valores do formulário como a pessoa os deixou, inclusive os que o schema recusa. Só voltam à tela em que estavam. */
export type RascunhoDaTela = { tela: string; valores: unknown }

/** `meu` guarda o texto da pessoa enquanto a tela mostra o que está salvo. */
export type Conflito = { motivo: ConflitoError["motivo"]; meu?: unknown; rascunho?: RascunhoDaTela }

/** O que pertence a um plano e nunca passa para outro. */
type Aberto = {
  plano: BusinessPlan | null
  resultado: ResultadoPlano | null
  /** Seções por salvar, inclusive as em conflito. */
  dirty: Set<ChaveSalvavel>
  /** Versão em que o texto de cada seção se baseou. Uma só para o plano validaria um texto antigo de outra seção. */
  bases: Partial<Record<ChaveSalvavel, string>>
  conflitos: Partial<Record<ChaveSalvavel, Conflito>>
  estadoSalvamento: EstadoSalvamento
  salvoEm?: Date
}

type PlanState = Aberto & {
  /** Planos deixados com texto por salvar: voltam como estavam quando reabertos. */
  guardados: Record<string, Aberto>
  /** Rascunho da tela com valor fora do schema: nada foi gravado, então a tela exibe "Não salvo" mesmo que o autosave conclua. */
  rascunhoInvalido: boolean
  /** Key do conteúdo: muda quando o texto da tela precisa ser refeito a partir da store. */
  revisao: number
  hidratar: (plano: PlanoAberto) => void
  /** Esquece o plano aberto, com o que ficou por salvar. */
  abandonar: () => void
  atualizarSecao: <S extends ChaveSalvavel>(secao: S, dados: BusinessPlan[S]) => void
  marcarSalvando: () => void
  /** `base` é a que foi enviada, e `versao`, a da resposta. */
  marcarSalvo: (id: string, secao: ChaveSalvavel, gravado: { dados: unknown; base?: string; versao?: string }) => void
  /** Vale só para o plano que falhou, e enquanto ele tiver o que salvar. */
  marcarErro: (id: string) => void
  marcarRascunhoInvalido: (invalido: boolean) => void
  /** A recusa vale para a base enviada: se ela já mudou, a resposta chegou tarde. */
  marcarConflito: (id: string, secao: ChaveSalvavel, motivo: Conflito["motivo"], base?: string) => void
  /** `rascunho`, só quando a seção está no formulário aberto. */
  mostrarSalvo: (secao: ChaveSalvavel, lido: PlanoAberto, rascunho?: RascunhoDaTela) => void
  /** Na pausa, a tela mostra o texto enviado. O que a pessoa escreveu e não entrou no envio fica em `meu`. */
  mostrarEnviado: (lido: PlanoAberto) => void
  /** A edição voltou: o que não entrou no envio espera uma escolha, como qualquer seção alterada. */
  retomarEscolhas: () => void
  voltarAoMeu: (secao: ChaveSalvavel, naTela: boolean) => void
  usarSalvo: (secao: ChaveSalvavel) => void
  /** O texto da pessoa passa a valer sobre esta versão. */
  manterMeu: (secao: ChaveSalvavel, versao?: string) => void
}

const SECOES = Object.keys(schemasSalvaveis) as ChaveSalvavel[]

const VAZIO: Aberto = {
  plano: null,
  resultado: null,
  dirty: new Set(),
  bases: {},
  conflitos: {},
  estadoSalvamento: "salvo",
  salvoEm: undefined,
}

/** Edição em andamento pode estar fora do schema; nesse caso mantém o último resultado válido. */
const calcular = (plano: BusinessPlan, anterior: ResultadoPlano | null) => {
  try {
    return calcularPlano(plano)
  } catch (erro) {
    if (erro instanceof ZodError) return anterior
    throw erro
  }
}

const comSecao = (s: Aberto, secao: ChaveSalvavel, dados: unknown) => {
  const plano = { ...s.plano, [secao]: dados } as BusinessPlan
  return { plano, resultado: calcular(plano, s.resultado) }
}

const semConflito = ({ conflitos }: Aberto, secao: ChaveSalvavel) => {
  const outros = { ...conflitos }
  delete outros[secao]
  return outros
}

const semPendencia = (s: Aberto, secao: ChaveSalvavel) => {
  const dirty = new Set(s.dirty)
  dirty.delete(secao)
  if (dirty.size === 0) return { dirty, estadoSalvamento: "salvo" as const }
  return { dirty, estadoSalvamento: s.estadoSalvamento === "erro" ? ("erro" as const) : ("pendente" as const) }
}

const abrir = (plano: PlanoAberto): Aberto => ({
  ...VAZIO,
  plano,
  resultado: calcular(plano, null),
  bases: plano.versao ? Object.fromEntries(SECOES.map((secao) => [secao, plano.versao])) : {},
})

const fatia = ({ plano, resultado, dirty, bases, conflitos, estadoSalvamento, salvoEm }: Aberto): Aberto => ({
  plano,
  resultado,
  dirty,
  bases,
  conflitos,
  estadoSalvamento,
  salvoEm,
})

/** Respostas chegam também depois da troca de plano: a mudança vai para o plano a que pertencem. */
const noPlano = (s: PlanState, id: string, mudar: (aberto: Aberto) => Partial<Aberto>): Partial<PlanState> => {
  if (s.plano?.id === id) return mudar(s)
  const guardado = s.guardados[id]
  return guardado ? { guardados: { ...s.guardados, [id]: { ...guardado, ...mudar(guardado) } } } : {}
}

export const usePlanStore = create<PlanState>()((set) => ({
  ...VAZIO,
  guardados: {},
  rascunhoInvalido: false,
  revisao: 0,

  hidratar: (plano) =>
    set((s) => {
      const guardados = { ...s.guardados }
      const guardado = guardados[plano.id]
      delete guardados[plano.id]
      if (s.plano && s.plano.id !== plano.id && s.dirty.size > 0) guardados[s.plano.id] = fatia(s)
      const novo = guardado?.dirty.size ? guardado : { ...abrir(plano), salvoEm: s.plano?.id === plano.id ? s.salvoEm : undefined }
      return { ...novo, guardados, rascunhoInvalido: false, revisao: s.revisao + 1 }
    }),

  abandonar: () => set((s) => ({ ...VAZIO, rascunhoInvalido: false, revisao: s.revisao + 1 })),

  atualizarSecao: (secao, dados) =>
    set((s) => {
      const conflito = s.conflitos[secao]
      // Com o texto salvo na tela, escrever nele se confundiria com o da pessoa.
      if (!s.plano || travaPlano.travado(s.plano.id) || conflito?.meu !== undefined) return s
      return {
        ...comSecao(s, secao, dados),
        dirty: new Set(s.dirty).add(secao),
        // O que está no formulário passa a ser este texto: o rascunho guardado envelheceu.
        conflitos: conflito?.rascunho ? { ...s.conflitos, [secao]: { motivo: conflito.motivo } } : s.conflitos,
        estadoSalvamento: "pendente",
      }
    }),

  marcarSalvando: () => set({ estadoSalvamento: "salvando" }),

  marcarSalvo: (id, secao, { dados, base, versao }) =>
    set((s) =>
      noPlano(s, id, (a) => {
        // Uma resposta atrasada não leva a base para trás.
        const vale = versao && (a.bases[secao] === base || versaoPosterior(versao, a.bases[secao]))
        const bases = vale ? { ...a.bases, [secao]: versao } : a.bases
        if (a.plano?.[secao] !== dados || a.conflitos[secao]) return { bases }
        return { bases, ...semPendencia(a, secao), salvoEm: new Date() }
      }),
    ),

  marcarErro: (id) => set((s) => noPlano(s, id, (a) => (a.dirty.size > 0 ? { estadoSalvamento: "erro" } : {}))),

  marcarRascunhoInvalido: (invalido) => set({ rascunhoInvalido: invalido }),

  marcarConflito: (id, secao, motivo, base) =>
    set((s) => noPlano(s, id, (a) => (a.bases[secao] === base ? { conflitos: { ...a.conflitos, [secao]: { motivo } }, estadoSalvamento: "erro" } : {}))),

  mostrarSalvo: (secao, lido, rascunho) =>
    set((s) => ({
      ...comSecao(s, secao, lido[secao]),
      bases: { ...s.bases, [secao]: lido.versao },
      conflitos: { ...s.conflitos, [secao]: { motivo: "secao_alterada", meu: s.plano?.[secao], rascunho } },
      revisao: s.revisao + Number(Boolean(rascunho)),
    })),

  mostrarEnviado: (lido) =>
    set((s) => {
      if (!s.plano) return s
      const conflitos = { ...s.conflitos }
      const dirty = new Set(s.dirty)
      const bases = { ...s.bases }
      const plano = { ...s.plano }
      let mudou = false
      for (const secao of SECOES) {
        const conflito = conflitos[secao]
        const naPausa = motivoDaPausa(conflito?.motivo)
        // Ainda sem resposta do servidor, ou à espera de uma escolha: segue como está.
        if (dirty.has(secao) && !naPausa) continue
        const meu = naPausa ? (conflito?.meu ?? s.plano[secao]) : undefined
        if (hashKey([plano[secao]]) !== hashKey([lido[secao]])) mudou = true
        Object.assign(plano, { [secao]: lido[secao] })
        bases[secao] = lido.versao
        if (!conflito || !naPausa) continue
        if (hashKey([meu]) !== hashKey([lido[secao]])) conflitos[secao] = { motivo: conflito.motivo, meu }
        else {
          delete conflitos[secao]
          dirty.delete(secao)
        }
      }
      const estadoSalvamento = dirty.size === 0 ? "salvo" : s.estadoSalvamento
      return { plano, resultado: calcular(plano, s.resultado), bases, conflitos, dirty, estadoSalvamento, revisao: s.revisao + Number(mudou) }
    }),

  retomarEscolhas: () =>
    set((s) => ({
      conflitos: Object.fromEntries(
        Object.entries(s.conflitos).map(([secao, conflito]) => [secao, motivoDaPausa(conflito.motivo) ? { ...conflito, motivo: "secao_alterada" as const } : conflito]),
      ),
    })),

  voltarAoMeu: (secao, naTela) =>
    set((s) => {
      const conflito = s.conflitos[secao]
      if (conflito?.meu === undefined) return s
      return {
        ...comSecao(s, secao, conflito.meu),
        conflitos: { ...s.conflitos, [secao]: { motivo: conflito.motivo, rascunho: conflito.rascunho } },
        revisao: s.revisao + Number(naTela),
      }
    }),

  usarSalvo: (secao) =>
    set((s) => (s.conflitos[secao]?.meu === undefined ? s : { conflitos: semConflito(s, secao), ...semPendencia(s, secao) })),

  manterMeu: (secao, versao) => set((s) => ({ conflitos: semConflito(s, secao), bases: { ...s.bases, [secao]: versao } })),
}))

type ComPlano = Aberto & { plano: BusinessPlan }

/** Planos com texto que só existe nesta aba, o aberto e os deixados. */
export const planosPorSalvar = (s: PlanState): ComPlano[] =>
  [s, ...Object.values(s.guardados)].filter((a): a is ComPlano => a.plano !== null && a.dirty.size > 0)

/** Sair da página perderia o texto deste plano. */
export const planoPorSalvar = (s: PlanState): string | undefined => planosPorSalvar(s)[0]?.plano.id

/** Sem uma escolha a fazer, o texto recusado aparece como não salvo. */
export function situacaoNaTela({ conflitos, rascunhoInvalido, estadoSalvamento }: PlanState): EstadoSalvamento {
  const motivos = Object.values(conflitos).map(({ motivo }) => motivo)
  if (motivos.includes("secao_alterada") && !motivos.includes("fora_da_equipe")) return "conflito"
  return motivos.length > 0 || rascunhoInvalido ? "erro" : estadoSalvamento
}
