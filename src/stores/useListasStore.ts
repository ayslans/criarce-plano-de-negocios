import { create } from "zustand"
import { itemSchema } from "@/features/lista/schema"
import { informado, type Gravacao, type Item, type ItemParaGravar, type Lista, type ServicoDaLista } from "@/features/lista/tipos"
import { parseNumeroBR } from "@/lib/formatters"
import type { EstadoSalvamento } from "@/stores/usePlanStore"

export type ItemEmEdicao = Pick<Item, "id" | "item" | "especificacoes" | "referencia"> & {
  /** Como a pessoa digitou. */
  quantidade: string
  /** Links das ofertas retiradas e ainda não gravadas. */
  retiradas: string[]
  /** O item mudou e perdeu as ofertas que tinha. */
  ofertasSairam?: boolean
}

export type ListaEmEdicao = {
  servico: ServicoDaLista
  /** A última leitura do servidor. */
  salva: Lista
  itens: ItemEmEdicao[]
  estado: EstadoSalvamento
  salvoEm?: Date
  sessaoExpirada?: boolean
  /** Sem resposta definitiva. É repetido igual, com a mesma chave, antes de sair um texto mais novo. */
  envio?: Gravacao
  /** `meu` guarda os itens da pessoa enquanto a tela mostra os que estão salvos. */
  conflito?: { meu?: ItemEmEdicao[] }
}

type ListasState = { listas: Record<string, ListaEmEdicao> }

/** As listas que o mentor edita, por startup. Só na memória da página. Quem as grava é `salvar-lista.ts`. */
export const useListasStore = create<ListasState>(() => ({ listas: {} }))

export const listaEmEdicao = (startup: string): ListaEmEdicao | undefined => useListasStore.getState().listas[startup]

/** Resposta que chega depois de a lista ser esquecida não a traz de volta. */
export function mudarLista(startup: string, mudar: (lista: ListaEmEdicao) => Partial<ListaEmEdicao>) {
  const lista = listaEmEdicao(startup)
  if (lista) useListasStore.setState(({ listas }) => ({ listas: { ...listas, [startup]: { ...lista, ...mudar(lista) } } }))
}

export const esquecerLista = (startup: string) =>
  useListasStore.setState(({ listas }) => ({ listas: Object.fromEntries(Object.entries(listas).filter(([id]) => id !== startup)) }))

export const descartarListas = () => useListasStore.setState(useListasStore.getInitialState())

const paraEditar = ({ id, item, quantidade, especificacoes, referencia }: Item): ItemEmEdicao => ({ id, item, quantidade: String(quantidade), especificacoes, referencia, retiradas: [] })

export const conferirItem = ({ quantidade, ...textos }: ItemEmEdicao) => itemSchema.safeParse({ ...textos, quantidade: parseNumeroBR(quantidade) })

export const mesmoTexto = (a: ItemParaGravar[], b: ItemParaGravar[]) => {
  const texto = (itens: ItemParaGravar[]) => JSON.stringify(itens.map((item) => ({ id: item.id, ...informado(item) })))
  return texto(a) === texto(b)
}

/** O que a pesquisa considera: a quantidade não muda os preços. */
export const produtoDe = ({ item, especificacoes, referencia }: ItemParaGravar) => JSON.stringify([item, especificacoes, referencia])

/** Um item por corrigir segue como estava salvo, para não impedir os demais. */
export const paraGravar = ({ salva, itens }: ListaEmEdicao): ItemParaGravar[] =>
  itens.flatMap((emEdicao) => {
    const { id, retiradas } = emEdicao
    const valido = conferirItem(emEdicao).data ?? salva.itens.find((item) => item.id === id)
    return valido ? { id, ...informado(valido), ...(retiradas.length > 0 && { retiradas }) } : []
  })

/** Há o que mandar ao servidor. */
export const porGravar = (lista: ListaEmEdicao) => !mesmoTexto(paraGravar(lista), lista.salva.itens) || lista.itens.some(({ retiradas }) => retiradas.length > 0)

const emBranco = ({ salva }: ListaEmEdicao, { id, item, especificacoes, referencia }: ItemEmEdicao) =>
  !`${item}${especificacoes}${referencia}`.trim() && !salva.itens.some((salvo) => salvo.id === id)

/** O texto só existe nesta aba, ou ainda não se sabe se chegou ao servidor. Um item novo e vazio não conta. */
export const porSalvar = (lista: ListaEmEdicao) =>
  lista.envio !== undefined || lista.conflito?.meu !== undefined || porGravar(lista) || lista.itens.some((item) => !conferirItem(item).success && !emBranco(lista, item))

export const listasPorSalvar = ({ listas }: ListasState = useListasStore.getState()): string[] => Object.keys(listas).filter((startup) => porSalvar(listas[startup]))

export const mudarItens = (startup: string, mudar: (itens: ItemEmEdicao[]) => ItemEmEdicao[]) =>
  mudarLista(startup, (lista) => {
    const itens = mudar(lista.itens)
    if (lista.estado === "salvando") return { itens }
    return { itens, estado: porSalvar({ ...lista, itens }) ? "pendente" : "salvo" }
  })

/** As ofertas de `outros` entram onde são mais novas e o produto é o mesmo. */
const comOfertasMaisNovas = (itens: Item[], outros: Item[]) =>
  itens.map((item) => {
    const outro = outros.find(({ id }) => id === item.id)
    const maisNova = outro && produtoDe(outro) === produtoDe(item) && (outro.pesquisadoEm ?? "") > (item.pesquisadoEm ?? "")
    return maisNova ? { ...item, pesquisadoEm: outro.pesquisadoEm, ofertas: outro.ofertas } : item
  })

function receber(lista: ListaEmEdicao, lida: Lista): Partial<ListaEmEdicao> {
  const { salva, itens, conflito } = lista
  // Pedida antes de uma gravação e recebida depois dela: a tela já está à frente.
  if ((lida.versao ?? 0) < (salva.versao ?? 0)) return {}
  if (mesmoTexto(lida.itens, salva.itens)) return { salva: lida }
  // Outra janela mudou os itens. Com a base antiga, o servidor pede a escolha na próxima gravação.
  if (conflito || porSalvar(lista)) return { salva: { ...salva, itens: comOfertasMaisNovas(salva.itens, lida.itens) } }
  return { salva: lida, itens: [...lida.itens.map(paraEditar), ...itens.filter((item) => emBranco(lista, item))] }
}

/** Uma leitura ou a resposta de uma pesquisa. Nunca muda o que está sendo escrito. */
export function receberLista(startup: string, servico: ServicoDaLista, lida: Lista) {
  if (listaEmEdicao(startup)) return mudarLista(startup, (lista) => receber(lista, lida))
  const nova: ListaEmEdicao = { servico, salva: lida, itens: lida.itens.map(paraEditar), estado: "salvo" }
  useListasStore.setState(({ listas }) => ({ listas: { ...listas, [startup]: nova } }))
}

export function receberGravacao(startup: string, gravacao: Gravacao, lida: Lista) {
  mudarLista(startup, (lista) => {
    if (lista.envio !== gravacao) return {}
    const comum = { envio: undefined, sessaoExpirada: false }
    // A repetição de um envio já atendido traz a lista de agora, que outra janela pode ter mudado.
    if (!mesmoTexto(lida.itens, gravacao.itens)) return { ...comum, conflito: {}, estado: "erro" }
    const retiradas = new Map(gravacao.itens.map((item) => [item.id, item.retiradas ?? []]))
    const itens = lista.itens.map((item) => {
      const [antes, depois] = [lista.salva.itens, lida.itens].map((lidos) => lidos.find(({ id }) => id === item.id))
      const sairam = antes && depois && antes.ofertas.length > 0 && produtoDe(antes) !== produtoDe(depois)
      return { ...item, retiradas: item.retiradas.filter((link) => !retiradas.get(item.id)?.includes(link)), ofertasSairam: sairam || item.ofertasSairam }
    })
    // Os preços que chegaram durante a gravação podem ser mais novos que os da resposta.
    const semRetirada = lista.salva.itens.filter(({ id }) => !retiradas.get(id)?.length)
    const nova = { ...lista, ...comum, itens, salva: { ...lida, itens: comOfertasMaisNovas(lida.itens, semRetirada) } }
    return { ...nova, estado: porSalvar(nova) ? "pendente" : "salvo", salvoEm: new Date() }
  })
}

/** "Ver o texto salvo": guarda os itens da pessoa e mostra os que estão salvos. */
export const mostrarSalva = (startup: string, lida: Lista) =>
  mudarLista(startup, ({ itens }) => ({ conflito: { meu: itens }, salva: lida, itens: lida.itens.map(paraEditar) }))

export const usarSalva = (startup: string) => mudarLista(startup, () => ({ conflito: undefined, estado: "salvo" }))

export const voltarAosMeus = (startup: string) => mudarLista(startup, ({ itens, conflito }) => ({ itens: conflito?.meu ?? itens, conflito: {} }))
