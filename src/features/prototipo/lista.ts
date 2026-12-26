import { informado, type Alteracao, type Informado, type Item, type Mudanca, type ServicoDaLista } from "@/features/lista/tipos"
import { ofertasDeExemplo, USUARIOS } from "@/features/prototipo/dados-iniciais"
import { nomeStartup } from "@/features/prototipo/startups"
import { guardarLista, usePrototipo } from "@/features/prototipo/store"
import type { StartupId } from "@/features/prototipo/tipos"
import { RecusaError } from "@/lib/api"
import { formatarMoeda } from "@/lib/formatters"
import { produtoDe } from "@/stores/useListasStore"

const POR_PAGINA = 20
/** O bastante para o andamento aparecer. */
const ESPERA_MS = 800

const reais = (centavos: number) => formatarMoeda(centavos / 100).replace(/\s/g, " ")

function doItem(antes: Item | undefined, depois: Item): Mudanca[] {
  const { item, pesquisadoEm } = depois
  if (!antes) return [{ tipo: "incluido", item }]
  const campos = (Object.keys(informado(depois)) as (keyof Informado)[])
    .filter((campo) => antes[campo] !== depois[campo])
    .map((campo): Mudanca => ({ tipo: "campo", item, campo, antes: String(antes[campo]), depois: String(depois[campo]) }))
  const [velhas, novas] = [antes, depois].map(({ ofertas }) => new Map(ofertas.map(({ loja, precoCentavos }) => [loja, reais(precoCentavos)])))
  const ofertas: Mudanca[] = [
    ...[...novas].filter(([loja]) => !velhas.has(loja)).map(([campo, preco]): Mudanca => ({ tipo: "oferta", item, campo, depois: preco })),
    ...[...velhas].filter(([loja]) => !novas.has(loja)).map(([campo, preco]): Mudanca => ({ tipo: "oferta", item, campo, antes: preco })),
  ]
  const semNovidade = pesquisadoEm !== null && pesquisadoEm !== antes.pesquisadoEm && ofertas.length === 0
  return [...campos, ...ofertas, ...(semNovidade ? [{ tipo: "preco", item } as const] : [])]
}

const comparar = (antes: Item[], depois: Item[]): Mudanca[] => [
  ...depois.flatMap((item) => doItem(antes.find(({ id }) => id === item.id), item)),
  ...antes.filter(({ id }) => !depois.some((item) => item.id === id)).map(({ item }): Mudanca => ({ tipo: "retirado", item })),
]

const semMudanca = (a: Omit<Item, "id">[], b: Omit<Item, "id">[]) => {
  const texto = (itens: Omit<Item, "id">[]) => JSON.stringify(itens.map(({ pesquisadoEm, ofertas, ...item }) => ({ ...informado(item), pesquisadoEm, ofertas })))
  return texto(a) === texto(b)
}

/** O lugar da API no protótipo: as mesmas regras, com a lista no navegador e ofertas fictícias. */
export function listaDoPrototipo(id: StartupId): ServicoDaLista {
  const guardada = () => usePrototipo.getState().listas[id]
  const lida = () => {
    const { versao, itens, envios } = guardada()
    return { startup: nomeStartup(id, usePrototipo.getState().startups[id]), versao: versao || null, itens, enviadaEm: envios.at(0)?.enviadaEm ?? null }
  }

  function incluir(acao: Alteracao["acao"], itens: Item[], mudancas: Mudanca[]) {
    const { versao, envios, alteracoes } = guardada()
    const [data, autoria] = [new Date().toISOString(), USUARIOS.find(({ papel }) => papel === "mentor")!.nome]
    guardarLista(id, {
      versao: versao + 1,
      itens,
      envios: acao === "envio" ? [{ enviadaEm: data, autoria, itens }, ...envios] : envios,
      alteracoes: [{ versao: versao + 1, acao, autoria, data, mudancas }, ...alteracoes],
    })
    return lida()
  }

  // Outra aba do protótipo pode ter gravado antes.
  const conferir = (versao: number | null) => {
    if ((versao ?? 0) !== guardada().versao) throw new RecusaError("Esta lista mudou em outra janela.", "lista_alterada")
  }

  return {
    ler: async () => lida(),
    gravar: async ({ versao, itens }) => {
      conferir(versao)
      const antes = guardada().itens
      const depois = itens.map(({ retiradas = [], ...item }): Item => {
        const salvo = antes.find((outro) => outro.id === item.id)
        if (!salvo || produtoDe(salvo) !== produtoDe(item)) return { ...item, pesquisadoEm: null, ofertas: [] }
        const ofertas = salvo.ofertas.filter(({ link }) => !retiradas.includes(link))
        // Sem nenhuma, o item volta a esperar uma pesquisa.
        return { ...item, ofertas, pesquisadoEm: retiradas.length > 0 && ofertas.length === 0 ? null : salvo.pesquisadoEm }
      })
      const mudancas = comparar(antes, depois)
      return mudancas.length > 0 ? incluir(mudancas.every(({ tipo }) => tipo === "oferta") ? "oferta" : "itens", depois, mudancas) : lida()
    },
    enviar: async (versao) => {
      conferir(versao)
      const { itens, envios } = guardada()
      if (envios.length > 0 && semMudanca(envios[0].itens, itens)) throw new RecusaError("Esta lista já foi enviada.", "lista_ja_enviada")
      return incluir("envio", itens, [{ tipo: "envio", item: "", depois: String(itens.length) }])
    },
    pesquisar: async (alvo, _, signal) => {
      await new Promise((r) => setTimeout(r, ESPERA_MS))
      signal.throwIfAborted()
      const antes = guardada().itens
      const depois = antes.map((item) => (item.id === alvo ? { ...item, pesquisadoEm: new Date().toISOString(), ofertas: ofertasDeExemplo(item.item) } : item))
      return incluir("precos", depois, comparar(antes, depois))
    },
    historico: async (antes = Infinity) => {
      const restantes = guardada().alteracoes.filter(({ versao }) => versao < antes)
      const alteracoes = restantes.slice(0, POR_PAGINA)
      return { alteracoes, proxima: restantes.length > POR_PAGINA ? alteracoes.at(-1)!.versao : null }
    },
  }
}
