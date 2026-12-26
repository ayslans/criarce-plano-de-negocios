import { z } from "zod"
import { create } from "zustand"
import { persist, type PersistStorage } from "zustand/middleware"
import type { Perfil, Trilha } from "@/features/jornada/tipos"
import { descartarRascunhos } from "@/features/mentor/rascunhos"
import { modoDemo, novaChave, PREFIXO_PLANO } from "@/features/plano/cliente-planos"
import { businessPlanSchema } from "@/features/plano/schema"
import { conclusoesIniciais, equipesIniciais, hojeMais, jornadasIniciais, listasIniciais, listaVazia, USUARIOS } from "@/features/prototipo/dados-iniciais"
import { planoDeExemplo } from "@/features/prototipo/plano-exemplo"
import {
  editavel,
  planoDaStartup,
  type Documento,
  type EquipeDaStartup,
  type Jornada,
  type ListaDaStartup,
  type Parecer,
  type StartupId,
  type TipoDocumento,
  type UsuarioId,
} from "@/features/prototipo/tipos"
import { RecusaError } from "@/lib/api"
import { armazenamentoDaAba, armazenamentoLocal, semPersistencia } from "@/lib/armazenamento"
import { travaPlano } from "@/stores/trava-plano"
import { descartarListas, esquecerLista } from "@/stores/useListasStore"
import { usePlanStore } from "@/stores/usePlanStore"

type Estado = {
  sessao: UsuarioId | null
  startups: Record<StartupId, Jornada>
  /** Nulo: sem equipe. */
  equipes: Record<StartupId, EquipeDaStartup | null>
  /** Falso depois que o CriarCE encerra o acesso de Helena. */
  mentoraAtiva: boolean
  /** Dia em que o CriarCE registrou cada fase, em AAAA-MM-DD. */
  conclusoes: Record<StartupId, Record<number, string>>
  /** A Lista de Compras de cada equipe, com o que a mentora já enviou. */
  listas: Record<StartupId, ListaDaStartup>
}

const parecerSchema = z.object({
  // Falta nos registros anteriores à correção de pareceres.
  id: z.string().catch(novaChave),
  resultado: z.enum(["aceito", "ajustes"]),
  orientacao: z.string(),
  prazo: z.iso.date().nullable(),
  autoria: z.string(),
  data: z.iso.date(),
})
const documentoSchema = z
  .object({
    situacao: z.enum(["nao-iniciado", "em-preenchimento", "em-avaliacao", "ajustes", "aceito"]),
    respostas: z.record(z.string(), z.string()),
    enviadoEm: z.iso.date().nullable(),
    pareceres: z.array(parecerSchema),
  })
  // As telas contam com o parecer e com o prazo dos ajustes.
  .refine(({ situacao, pareceres }) => situacao !== "aceito" || pareceres.length > 0)
  .refine(({ situacao, pareceres }) => situacao !== "ajustes" || Boolean(pareceres.at(-1)?.prazo))
const jornadaSchema = z.object({
  perfil: z
    .object({ nome: z.string(), startup: z.string(), papel: z.string(), cidade: z.string(), telefone: z.string(), maiorDeIdade: z.boolean() })
    .nullable(),
  trilha: z.enum(["ideacao", "tracao"]).nullable(),
  documentos: z.object({ plano: documentoSchema, requisitos: documentoSchema, levantamento: documentoSchema }),
})
const equipeSchema = z.object({ colega: z.enum(["representante", "integrante"]).nullable(), mentoria: z.boolean() }).nullable()
const conclusoesSchema = z.record(z.string(), z.iso.date())
const itemSemIdSchema = z.object({
  item: z.string(),
  quantidade: z.number(),
  especificacoes: z.string(),
  referencia: z.string(),
  pesquisadoEm: z.iso.datetime().nullable(),
  ofertas: z.array(z.object({ loja: z.string(), produto: z.string(), precoCentavos: z.number(), moeda: z.literal("BRL"), link: z.url() })),
})
const listaSchema = z.object({
  versao: z.int(),
  itens: z.array(itemSemIdSchema.extend({ id: z.string() })),
  envios: z.array(z.object({ enviadaEm: z.iso.datetime(), autoria: z.string(), itens: z.array(itemSemIdSchema) })),
  alteracoes: z.array(
    z.object({
      versao: z.int(),
      acao: z.enum(["itens", "pedido", "precos", "oferta", "envio"]),
      autoria: z.string(),
      data: z.iso.datetime(),
      mudancas: z.array(
        z.object({
          tipo: z.enum(["incluido", "retirado", "campo", "preco", "oferta", "pedido", "envio"]),
          item: z.string(),
          campo: z.string().optional(),
          antes: z.string().optional(),
          depois: z.string().optional(),
        }),
      ),
    }),
  ),
})
const estadoSchema: z.ZodType<Estado> = z.object({
  sessao: z.enum(["marina", "caio", "helena", "rafael"]).nullable().catch(null),
  startups: z.object({ marina: jornadaSchema, caio: jornadaSchema }),
  // Faltam nos registros anteriores à equipe. Cada um tem o próprio `catch`: um defeito aqui não descarta os documentos.
  equipes: z
    .object({ marina: equipeSchema.catch(() => equipesIniciais().marina), caio: equipeSchema.catch(() => equipesIniciais().caio) })
    .catch(equipesIniciais),
  mentoraAtiva: z.boolean().catch(true),
  conclusoes: z
    .object({ marina: conclusoesSchema.catch(() => conclusoesIniciais().marina), caio: conclusoesSchema.catch(() => conclusoesIniciais().caio) })
    .catch(conclusoesIniciais),
  listas: z
    .object({ marina: listaSchema.catch(() => listasIniciais().marina), caio: listaSchema.catch(() => listasIniciais().caio) })
    .catch(listasIniciais),
})

const estadoInicial = (): Estado => ({
  sessao: null,
  startups: jornadasIniciais(),
  equipes: equipesIniciais(),
  mentoraAtiva: true,
  conclusoes: conclusoesIniciais(),
  listas: listasIniciais(),
})

/** `falhou`: o navegador não guardou a última alteração, que vale só até a página ser recarregada. */
export const useGravacao = create(() => ({ falhou: false }))

function gravar(acao: () => void) {
  try {
    acao()
    useGravacao.setState({ falhou: semPersistencia() })
  } catch {
    useGravacao.setState({ falhou: true })
  }
}

const CHAVE_SESSAO = "criarce:prototipo:sessao"

// O usuário é de cada aba: dá para ter a startup em uma e a mentora em outra. O restante é de todas.
// Com JSON quebrado ou no servidor, valem os dados iniciais.
const armazenamento: PersistStorage<Estado> = {
  getItem: (nome) => {
    try {
      const lido = JSON.parse(armazenamentoLocal().getItem(nome) ?? "null")
      if (lido?.state) lido.state.sessao = armazenamentoDaAba().getItem(CHAVE_SESSAO) || null
      return lido
    } catch {
      return null
    }
  },
  setItem: (nome, { state: { sessao, ...comum }, version }) =>
    gravar(() => {
      armazenamentoDaAba().setItem(CHAVE_SESSAO, sessao ?? "")
      armazenamentoLocal().setItem(nome, JSON.stringify({ state: comum, version }))
    }),
  removeItem: () => {},
}

export const usePrototipo = create<Estado>()(
  persist(estadoInicial, {
    name: "criarce:prototipo",
    // Campo novo entra no schema com valor inicial. Outra versão passaria por `migrate`, que descarta os documentos.
    version: 1,
    storage: armazenamento,
    migrate: () => null as unknown as Estado,
    merge: (lido, atual) => estadoSchema.safeParse(lido).data ?? atual,
  }),
)

function planoValido(id: StartupId): boolean {
  try {
    const bruto = armazenamentoLocal().getItem(PREFIXO_PLANO + planoDaStartup[id])
    return businessPlanSchema.safeParse(JSON.parse(bruto ?? "null")).success
  } catch {
    return false
  }
}

/** Grava só os planos do protótipo que faltam ou estão corrompidos; `recriar` sobrescreve os dois. */
function garantirPlanos(recriar = false) {
  for (const id of ["marina", "caio"] as const) {
    if (!recriar && planoValido(id)) continue
    gravar(() => armazenamentoLocal().setItem(PREFIXO_PLANO + planoDaStartup[id], JSON.stringify(planoDeExemplo(id))))
  }
}

// Cobre o endereço aberto direto com a sessão já escolhida. Só no protótipo.
if (modoDemo && typeof window !== "undefined") garantirPlanos()

export const entrarComo = (id: UsuarioId) => {
  // Quem entra não pode ver o plano aberto por outra pessoa nesta aba.
  usePlanStore.setState(usePlanStore.getInitialState())
  usePrototipo.setState({ sessao: id })
  garantirPlanos()
}

export const sair = () => usePrototipo.setState({ sessao: null })

export const recomecar = () => {
  // Antes de regravar: com um plano na store, o salvamento automático escreveria a edição antiga por cima.
  usePlanStore.setState(usePlanStore.getInitialState())
  descartarRascunhos()
  descartarListas()
  usePrototipo.setState(estadoInicial())
  garantirPlanos(true)
}

const mudarJornada = (id: StartupId, mudanca: Partial<Jornada>) =>
  usePrototipo.setState(({ startups }) => ({ startups: { ...startups, [id]: { ...startups[id], ...mudanca } } }))

const documentoDe = (id: StartupId, tipo: TipoDocumento) => usePrototipo.getState().startups[id].documentos[tipo]

const mudarDocumento = (id: StartupId, tipo: TipoDocumento, mudanca: Partial<Documento>) => {
  const { documentos } = usePrototipo.getState().startups[id]
  mudarJornada(id, { documentos: { ...documentos, [tipo]: { ...documentos[tipo], ...mudanca } } })
}

travaPlano.travado = (planoId) =>
  (["marina", "caio"] as const).some((id) => planoDaStartup[id] === planoId && !editavel(documentoDe(id, "plano").situacao))

// Outra aba enviou ou avaliou: esta relê antes de gravar por cima.
if (typeof window !== "undefined")
  window.addEventListener("storage", ({ key }) => {
    if (key === "criarce:prototipo") void usePrototipo.persist.rehydrate()
  })

export const salvarPerfil = (id: StartupId, perfil: Perfil) => mudarJornada(id, { perfil })

export const escolherTrilha = (id: StartupId, trilha: Trilha) => mudarJornada(id, { trilha })

export const responder = (id: StartupId, tipo: "requisitos" | "levantamento", campo: string, valor: string) => {
  const { situacao, respostas } = documentoDe(id, tipo)
  if (!editavel(situacao)) return
  // Com ajustes pedidos, a situação e o prazo continuam à vista até o reenvio.
  mudarDocumento(id, tipo, { situacao: situacao === "ajustes" ? "ajustes" : "em-preenchimento", respostas: { ...respostas, [campo]: valor } })
}

export const iniciarPlano = (id: StartupId) => {
  if (documentoDe(id, "plano").situacao === "nao-iniciado") mudarDocumento(id, "plano", { situacao: "em-preenchimento" })
}

export const enviar = (id: StartupId, tipo: TipoDocumento) => {
  if (editavel(documentoDe(id, tipo).situacao)) mudarDocumento(id, tipo, { situacao: "em-avaliacao", enviadoEm: hojeMais(0) })
}

export const registrarParecer = (id: StartupId, tipo: TipoDocumento, parecer: Pick<Parecer, "resultado" | "orientacao" | "prazo">) => {
  const { situacao, pareceres, enviadoEm } = documentoDe(id, tipo)
  const { resultado } = parecer
  // Fora da avaliação, só ajustes: corrigem o parecer anterior ou reabrem o documento aceito.
  if (!enviadoEm || (situacao === "ajustes" && resultado === "aceito")) return
  const orientacao = parecer.orientacao.trim()
  if (!orientacao) throw new Error("Informe a orientação do parecer.")
  if (resultado === "ajustes" && !parecer.prazo) throw new Error("Informe o prazo dos ajustes.")
  const prazo = resultado === "ajustes" ? parecer.prazo : null
  const autoria = USUARIOS.find((u) => u.papel === "mentor")!.nome
  mudarDocumento(id, tipo, { situacao: resultado, pareceres: [...pareceres, { id: novaChave(), resultado, orientacao, prazo, autoria, data: hojeMais(0) }] })
}

// O vínculo termina com a equipe.
const mudarEquipe = (id: StartupId, equipe: EquipeDaStartup | null) => usePrototipo.setState(({ equipes }) => ({ equipes: { ...equipes, [id]: equipe } }))

const mudarConclusoes = (id: StartupId, doDia: Record<number, string>) =>
  usePrototipo.setState(({ conclusoes }) => ({ conclusoes: { ...conclusoes, [id]: doDia } }))

export const guardarLista = (id: StartupId, lista: ListaDaStartup) => usePrototipo.setState(({ listas }) => ({ listas: { ...listas, [id]: lista } }))

/** Repetir não muda a data. */
export const concluirFase = (id: StartupId, fase: number) => {
  const { equipes, conclusoes } = usePrototipo.getState()
  if (!equipes[id]) throw new RecusaError("Esta equipe foi desfeita.")
  mudarConclusoes(id, { [fase]: hojeMais(0), ...conclusoes[id] })
}

export const desfazerFase = (id: StartupId, fase: number) => {
  const outras = Object.entries(usePrototipo.getState().conclusoes[id]).filter(([numero]) => Number(numero) !== fase)
  mudarConclusoes(id, Object.fromEntries(outras))
}

export const criarEquipe = (id: StartupId) => mudarEquipe(id, { colega: null, mentoria: false })

/** Sair ou desfazer. O envio, os pareceres, as conclusões e a Lista de Compras ficam com a equipe: os documentos voltam a ser preenchidos. */
export const deixarEquipe = (id: StartupId) => {
  const { documentos } = usePrototipo.getState().startups[id]
  for (const tipo of Object.keys(documentos) as TipoDocumento[])
    if (documentos[tipo].enviadoEm) mudarDocumento(id, tipo, { situacao: "em-preenchimento", enviadoEm: null, pareceres: [] })
  mudarConclusoes(id, {})
  esquecerLista(id)
  guardarLista(id, listaVazia())
  mudarEquipe(id, null)
}

/** Nulo encerra a participação de Bruna. */
export const mudarColega = (id: StartupId, colega: EquipeDaStartup["colega"]) => {
  const equipe = usePrototipo.getState().equipes[id]
  // Outra aba pode ter encerrado antes, com a confirmação aberta nesta.
  if (!equipe?.colega) throw new RecusaError("Esta pessoa não participa mais da equipe.")
  mudarEquipe(id, { ...equipe, colega })
}

export const definirMentoria = (id: StartupId, mentoria: boolean) => {
  const { equipes, mentoraAtiva } = usePrototipo.getState()
  const equipe = equipes[id]
  if (equipe) mudarEquipe(id, { ...equipe, mentoria: mentoria && mentoraAtiva })
}

/** Sem acesso, os vínculos de Helena deixam de valer. Só "Recomeçar" a traz de volta. */
export const encerrarAcesso = () => void usePrototipo.setState({ mentoraAtiva: false })
