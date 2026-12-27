import type { Item, Oferta } from "@/features/lista/tipos"
import type { Documento, EquipeDaStartup, Jornada, ListaDaStartup, StartupId, Usuario } from "@/features/prototipo/tipos"

export const USUARIOS: readonly Usuario[] = [
  {
    id: "marina",
    nome: "Marina Lopes",
    papel: "startup",
    descricaoPapel: "Empreendedora, Horta Viva",
    texto: "Acaba de chegar. Conheça o Ivo, escolha a trilha e veja o mapa.",
    etiqueta: "Primeiro acesso",
  },
  {
    id: "caio",
    nome: "Caio Torres",
    papel: "startup",
    descricaoPapel: "Empreendedor, Maré Clara",
    texto: "Já tem documentos em andamento e um parecer com prazo para ler.",
    etiqueta: "Jornada em andamento",
  },
  {
    id: "helena",
    nome: "Helena Prado",
    papel: "mentor",
    descricaoPapel: "Mentora",
    texto: "Avalia os documentos enviados por Marina e Caio e registra o parecer.",
    etiqueta: "Mentoria",
  },
  {
    id: "rafael",
    nome: "Rafael Nunes",
    papel: "criarce",
    descricaoPapel: "Equipe do CriarCE",
    texto: "Convida mentores e define quem acompanha cada startup.",
    etiqueta: "Administração",
  },
]

/** A data de cada fase que o CriarCE registrou. */
export const conclusoesIniciais = (): Record<StartupId, Record<number, string>> => ({ marina: {}, caio: { 1: hojeMais(-5) } })

/** Participa da equipe de Caio e não é usuária de teste. */
export const BRUNA = { id: "bruna", nome: "Bruna Reis", funcao: "Produto" }

/** Data local em AAAA-MM-DD, a partir de hoje. */
export function hojeMais(dias: number, hoje = new Date()): string {
  const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias)
  const dois = (n: number) => String(n).padStart(2, "0")
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`
}

const documento = (dados: Partial<Documento> = {}): Documento => ({
  situacao: "nao-iniciado",
  respostas: {},
  enviadoEm: null,
  pareceres: [],
  ...dados,
})

const marina = (): Jornada => ({
  perfil: null,
  trilha: null,
  documentos: { plano: documento(), requisitos: documento(), levantamento: documento() },
})

const caio = (): Jornada => ({
  perfil: { nome: "Caio Torres", startup: "Maré Clara", papel: "Sócio fundador", cidade: "Fortaleza", telefone: "(85) 90000-0000", maiorDeIdade: true },
  trilha: "ideacao",
  documentos: {
    plano: documento({
      situacao: "ajustes",
      enviadoEm: hojeMais(-3),
      pareceres: [
        {
          id: "exemplo",
          resultado: "ajustes",
          orientacao:
            "O problema e o público estão claros. Detalhe como o preço da assinatura foi definido e inclua o custo de reposição das sondas no plano financeiro.",
          prazo: hojeMais(10),
          autoria: "Helena Prado",
          data: hojeMais(-2),
        },
      ],
    }),
    requisitos: documento({
      situacao: "em-avaliacao",
      enviadoEm: hojeMais(-1),
      respostas: {
        objetivos: "Avisar o piscicultor quando a água do viveiro sair da faixa segura para os peixes.",
        requisitos: "Medir oxigênio dissolvido, pH e temperatura a cada 15 minutos, com alerta por mensagem e autonomia de sete dias sem energia da rede.",
        entregas: "Protótipo de boia com sondas, painel com histórico das medições e guia de instalação.",
        escopoNegativo: "Ficam fora o controle automático de aeradores e a venda de ração.",
        tarefas: "Escolher as sondas, montar a placa, programar os alertas e testar em um viveiro parceiro.",
        aprovacao: "Sete dias seguidos de medições, com erro dentro do limite das sondas, em um viveiro parceiro.",
      },
    }),
    levantamento: documento({
      situacao: "em-preenchimento",
      respostas: {
        contexto: "Pequenas pisciculturas medem a água à mão, uma vez ao dia, e perdem peixes quando o oxigênio cai de madrugada.",
        abordagens: "Boia com sondas e rádio LoRa, ou estação fixa na margem com bombeamento de amostra.",
        dados: "Oxigênio dissolvido, pH, temperatura, horário da medição e nível da bateria.",
        sugestoes: "Começar por um viveiro e uma boia, com alerta por mensagem.",
        pontosDeAtencao: "Calibração das sondas, incrustação na água e sinal de rede no interior.",
      },
    }),
  },
})

export const jornadasIniciais = (): Record<StartupId, Jornada> => ({ marina: marina(), caio: caio() })

/** Fictícias, e iguais para qualquer item. O domínio `.example` nunca é de uma loja. */
export const ofertasDeExemplo = (produto: string): Oferta[] =>
  ([["A", 1890], ["B", 2450], ["C", 3100]] as const).map(([letra, precoCentavos]) => ({
    loja: `Loja Exemplo ${letra}`,
    produto,
    precoCentavos,
    moeda: "BRL",
    link: `https://loja-${letra.toLowerCase()}.example/produto`,
  }))

export const listaVazia = (): ListaDaStartup => ({ versao: 0, itens: [], envios: [], alteracoes: [] })

function listaDeCaio(): ListaDaStartup {
  const as = (hora: string) => new Date(`${hojeMais(-1)}T${hora}:00`).toISOString()
  const item = (id: string, nome: string, quantidade: number, especificacoes: string, comOfertas = true): Item => ({
    id: id.repeat(32),
    item: nome,
    quantidade,
    especificacoes,
    referencia: "",
    pesquisadoEm: comOfertas ? as("09:40") : null,
    ofertas: comOfertas ? ofertasDeExemplo(nome) : [],
  })
  const itens = [
    item("1", "Sonda de oxigênio dissolvido", 1, "Saída analógica, com solução de calibração"),
    item("2", "Placa com rádio LoRa", 2, "915 MHz, com entrada para bateria"),
    item("3", "Caixa hermética", 1, "IP67, para uso externo", false),
  ]
  const autoria = "Helena Prado"
  return {
    versao: 2,
    itens,
    envios: [{ enviadaEm: as("10:05"), autoria, itens }],
    alteracoes: [
      { versao: 2, acao: "envio", autoria, data: as("10:05"), mudancas: [{ tipo: "envio", item: "", depois: String(itens.length) }] },
      { versao: 1, acao: "itens", autoria, data: as("09:30"), mudancas: itens.map((incluido) => ({ tipo: "incluido", item: incluido.item })) },
    ],
  }
}

export const listasIniciais = (): Record<StartupId, ListaDaStartup> => ({ marina: listaVazia(), caio: listaDeCaio() })

export const equipesIniciais = (): Record<StartupId, EquipeDaStartup | null> => ({ marina: null, caio: { colega: "integrante", mentoria: true } })
