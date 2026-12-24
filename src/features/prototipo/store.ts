import { z } from "zod"
import { create } from "zustand"
import { persist, type PersistStorage } from "zustand/middleware"
import { modoDemo, PREFIXO_PLANO } from "@/features/plano/cliente-planos"
import { businessPlanSchema } from "@/features/plano/schema"
import { hojeMais, jornadasIniciais, USUARIOS } from "@/features/prototipo/dados-iniciais"
import { planoDeExemplo } from "@/features/prototipo/plano-exemplo"
import {
  editavel,
  planoDaStartup,
  type Documento,
  type Jornada,
  type Parecer,
  type Perfil,
  type StartupId,
  type TipoDocumento,
  type Trilha,
  type UsuarioId,
} from "@/features/prototipo/tipos"
import { travaPlano } from "@/stores/trava-plano"
import { usePlanStore } from "@/stores/usePlanStore"

type Estado = { sessao: UsuarioId | null; startups: Record<StartupId, Jornada> }

const parecerSchema = z.object({
  resultado: z.enum(["aceito", "ajustes"]),
  orientacao: z.string(),
  prazo: z.string().nullable(),
  autoria: z.string(),
  data: z.string(),
})
const documentoSchema = z.object({
  situacao: z.enum(["nao-iniciado", "em-preenchimento", "em-avaliacao", "ajustes", "aceito"]),
  respostas: z.record(z.string(), z.string()),
  enviadoEm: z.string().nullable(),
  pareceres: z.array(parecerSchema),
})
const jornadaSchema = z.object({
  perfil: z
    .object({ nome: z.string(), startup: z.string(), papel: z.string(), cidade: z.string(), telefone: z.string(), maiorDeIdade: z.boolean() })
    .nullable(),
  trilha: z.enum(["ideacao", "tracao"]).nullable(),
  documentos: z.object({ plano: documentoSchema, requisitos: documentoSchema, levantamento: documentoSchema }),
})
const estadoSchema: z.ZodType<Estado> = z.object({
  sessao: z.enum(["marina", "caio", "helena"]).nullable(),
  startups: z.object({ marina: jornadaSchema, caio: jornadaSchema }),
})

const estadoInicial = (): Estado => ({ sessao: null, startups: jornadasIniciais() })

// Sem localStorage (servidor, navegador que bloqueia) ou com JSON quebrado, valem os dados iniciais.
const armazenamento: PersistStorage<Estado> = {
  getItem: (nome) => {
    try {
      return JSON.parse(window.localStorage.getItem(nome) ?? "null")
    } catch {
      return null
    }
  },
  setItem: (nome, valor) => {
    try {
      window.localStorage.setItem(nome, JSON.stringify(valor))
    } catch {
      // shortcut: sem cota ou sem acesso, o protótipo segue só na memória; avisar se virar app de verdade.
    }
  },
  removeItem: (nome) => window.localStorage.removeItem(nome),
}

export const usePrototipo = create<Estado>()(
  persist(estadoInicial, {
    name: "criarce:prototipo",
    version: 1,
    storage: armazenamento,
    migrate: () => null as unknown as Estado,
    merge: (lido, atual) => estadoSchema.safeParse(lido).data ?? atual,
  }),
)

function planoValido(id: StartupId): boolean {
  try {
    const bruto = window.localStorage.getItem(PREFIXO_PLANO + planoDaStartup[id])
    return businessPlanSchema.safeParse(JSON.parse(bruto ?? "null")).success
  } catch {
    return false
  }
}

/** Grava só os planos do protótipo que faltam ou estão corrompidos; `recriar` sobrescreve os dois. */
function garantirPlanos(recriar = false) {
  for (const id of ["marina", "caio"] as const) {
    if (!recriar && planoValido(id)) continue
    window.localStorage.setItem(PREFIXO_PLANO + planoDaStartup[id], JSON.stringify(planoDeExemplo(id)))
  }
}

// Cobre o endereço aberto direto com a sessão já escolhida. Só no protótipo.
if (modoDemo && typeof window !== "undefined") garantirPlanos()

export const entrarComo = (id: UsuarioId) => {
  // Quem entra não pode ver o plano aberto por outra pessoa nesta aba.
  usePlanStore.setState(usePlanStore.getInitialState())
  garantirPlanos()
  usePrototipo.setState({ sessao: id })
}

export const sair = () => usePrototipo.setState({ sessao: null })

export const recomecar = () => {
  // Antes de regravar: com um plano na store, o salvamento automático escreveria a edição antiga por cima.
  usePlanStore.setState(usePlanStore.getInitialState())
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
  mudarDocumento(id, tipo, { situacao: "em-preenchimento", respostas: { ...respostas, [campo]: valor } })
}

export const iniciarPlano = (id: StartupId) => {
  if (documentoDe(id, "plano").situacao === "nao-iniciado") mudarDocumento(id, "plano", { situacao: "em-preenchimento" })
}

export const enviar = (id: StartupId, tipo: TipoDocumento) => {
  if (editavel(documentoDe(id, tipo).situacao)) mudarDocumento(id, tipo, { situacao: "em-avaliacao", enviadoEm: hojeMais(0) })
}

export const registrarParecer = (id: StartupId, tipo: TipoDocumento, parecer: Pick<Parecer, "resultado" | "orientacao" | "prazo">) => {
  const { situacao, pareceres } = documentoDe(id, tipo)
  if (situacao !== "em-avaliacao") return
  const { resultado } = parecer
  const orientacao = parecer.orientacao.trim()
  if (!orientacao) throw new Error("Informe a orientação do parecer.")
  if (resultado === "ajustes" && !parecer.prazo) throw new Error("Informe o prazo dos ajustes.")
  const prazo = resultado === "ajustes" ? parecer.prazo : null
  const autoria = USUARIOS.find((u) => u.papel === "mentor")!.nome
  mudarDocumento(id, tipo, { situacao: resultado, pareceres: [...pareceres, { resultado, orientacao, prazo, autoria, data: hojeMais(0) }] })
}
