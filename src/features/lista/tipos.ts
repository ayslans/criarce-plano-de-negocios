export type Oferta = { loja: string; produto: string; precoCentavos: number; moeda: "BRL"; link: string }

/** O que o mentor escreve. */
export type Informado = { item: string; quantidade: number; especificacoes: string; referencia: string }

/** Com `pesquisadoEm` e sem ofertas, a pesquisa não encontrou nada. */
export type Item = Informado & { id: string; pesquisadoEm: string | null; ofertas: Oferta[] }

/** `versao` nula: a lista ainda não existe. `enviadaEm`: o último envio. */
export type Lista = { startup: string; versao: number | null; itens: Item[]; enviadaEm: string | null }

/** Uma lista que a startup recebeu. */
export type Envio = { enviadaEm: string; autoria: string; itens: Omit<Item, "id">[] }

/** `retiradas`: links das ofertas que o mentor retirou. */
export type ItemParaGravar = Informado & { id: string; retiradas?: string[] }

/** `versao`: a da leitura em que o texto se baseou. */
export type Gravacao = { versao: number | null; itens: ItemParaGravar[]; chave: string }

/** `campo`: o do item ou, em `preco` e `oferta`, a loja. No envio, `depois` é o total de itens. */
export type Mudanca = {
  tipo: "incluido" | "retirado" | "campo" | "preco" | "oferta" | "pedido" | "envio"
  item: string
  campo?: string
  antes?: string
  depois?: string
}
export type Alteracao = { versao: number; acao: "itens" | "pedido" | "precos" | "oferta" | "envio"; autoria: string; data: string; mudancas: Mudanca[] }

/** Da mais nova à mais antiga. `proxima` é o `antes` da página seguinte. */
export type Historico = { alteracoes: Alteracao[]; proxima: number | null }

/** A API ou, no protótipo, o navegador. Só `RecusaError` é definitiva: depois de outra falha, o pedido pode ter sido atendido. */
export interface ServicoDaLista {
  /** Nula para quem não acompanha mais a startup. */
  ler(): Promise<Lista | null>
  gravar(gravacao: Gravacao, keepalive: boolean): Promise<Lista>
  enviar(versao: number, chave: string): Promise<Lista>
  pesquisar(item: string, chave: string, signal: AbortSignal): Promise<Lista>
  historico(antes?: number): Promise<Historico>
}

export const informado = ({ item, quantidade, especificacoes, referencia }: Informado): Informado => ({ item, quantidade, especificacoes, referencia })
