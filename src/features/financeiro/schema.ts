import { z } from "zod"

/** Reais (float, como o Excel). */
const dinheiro = z.number().nonnegative().default(0)
/** Fração 0 a 1 (0,11 = 11%). */
const fracao = (padrao = 0) => z.number().min(0).max(1).default(padrao)
/** Percentual 0 a 100, unidade da aba PrazosEstoques. */
const percentual100 = z.number().min(0).max(100).default(0)
const inteiro = z.number().int().nonnegative().default(0)
const texto = z.string().default("")

const itemValor = z.object({ descricao: texto, valor: dinheiro })
const itemOutros = z.object({ descricao: texto, valor: dinheiro, taxaDepreciacao: fracao() })

const grupo = (taxaPadrao: number, max: number) =>
  z
    .object({ taxaDepreciacao: fracao(taxaPadrao), itens: z.array(itemValor).max(max).default([]) })
    .prefault({})

export const investimentoFixoSchema = z
  .object({
    construcoes: grupo(0.04, 1),
    maquinas: grupo(0.1, 10),
    moveis: grupo(0.1, 10),
    computadores: grupo(0.2, 10),
    taxaFranquia: grupo(0, 1),
    veiculos: grupo(0.2, 3),
    outros: z.object({ itens: z.array(itemOutros).max(10).default([]) }).prefault({}),
  })
  .prefault({})

export const prazosEstoquesSchema = z
  .object({
    percentualPrazoVenda: percentual100,
    diasPrazoVenda: inteiro,
    percentualPrazoCompra: percentual100,
    diasPrazoCompra: inteiro,
    diasEstoque: inteiro,
    estoqueInicial: dinheiro,
  })
  .prefault({})

const itemVenda = z.object({
  descricao: texto,
  quantidade: z.number().nonnegative().default(0),
  custoUnitario: dinheiro,
  preco: dinheiro,
})

export const faturamentoSchema = z
  .object({
    produtos: z.array(itemVenda).max(101).default([]),
    servicos: z.array(itemVenda).max(64).default([]),
  })
  .prefault({})

export const maoDeObraSchema = z
  .object({
    funcionarios: z
      .array(z.object({ cargo: texto, quantidade: inteiro, salario: dinheiro }))
      .max(11)
      .default([]),
    aliquotaEncargos: fracao().nullable().default(null),
    proLabore: dinheiro,
    aliquotaInssProLabore: fracao(0.11),
  })
  .prefault({})

export const custosFixosSchema = z
  .object({
    agua: dinheiro,
    luz: dinheiro,
    telefone: dinheiro,
    contador: dinheiro,
    despesasVeiculos: dinheiro,
    materialExpediente: dinheiro,
    aluguel: dinheiro,
    seguros: dinheiro,
    propaganda: dinheiro,
    manutencao: dinheiro,
    condominio: dinheiro,
    viagem: dinheiro,
    servicosTerceiros: dinheiro,
    onibusTaxisSelos: dinheiro,
    outros: z.array(itemValor).max(35).default([]),
  })
  .prefault({})

const comissao = z.object({
  descricao: texto,
  percentualFaturamento: fracao(),
  percentualComissao: fracao(),
})

export const outrosCustosVariaveisSchema = z
  .object({
    comissoes: z.array(comissao).max(10).default([]),
    cartoes: z.array(comissao).max(8).default([]),
    inadimplencia: fracao(0.015),
    outros: z.array(itemValor).max(10).default([]),
  })
  .prefault({})

/** Nomes exatos de Aliquotas!O3:O34 (lookup de Atividades). O motor deriva anexo e flags daqui. */
export const ATIVIDADES_SIMPLES = [
  "Comércio",
  "Indústria",
  "Locação de bens Móveis",
  "creche, pré-escola e estabelecimento de ensino fundamental",
  "agência terceirizada de correios",
  "agência de viagem e turismo",
  "centro de formação de condutores de veículos automotores de transporte terrestre de passageiros e de carga",
  "agência lotérica",
  "serviços de manutenção e reparação de automóveis, caminhões, ônibus, outros veículos pesados, tratores, máquinas e equipamentos agrícolas",
  "serviços de instalação, manutenção e reparação de acessórios para veículos automotores",
  "serviços de manutenção e reparação de motocicletas, motonetas e bicicletas",
  "serviços de instalação, manutenção e reparação de máquinas de escritório e de informática",
  "serviços de reparos hidráulicos, elétricos, pintura e carpintaria em residências ou estabelecimentos civis ou empresariais, bem como manutenção e reparação de aparelhos eletrodomésticos",
  "serviços de instalação e manutenção de aparelhos e sistemas de ar condicionado, refrigeração, ventilação, aquecimento e tratamento de ar em ambientes controlados",
  "veículos de comunicação, de radiodifusão sonora e de sons e imagens, e mídia externa",
  "construção de imóveis e obras de engenharia em geral, inclusive sob a forma de subempreitada",
  "transporte municipal de passageiros",
  "empresas montadoras de estandes para feiras",
  "escolas livres, de línguas estrangeiras, artes, cursos técnicos e gerenciais",
  "produção cultural e artística",
  "produção cinematográfica e de artes cênicas",
  "cumulativamente administração e locação de imóveis de terceiros",
  "academias de dança, de capoeira, de ioga e de artes marciais",
  "academias de atividades físicas, desportivas, de natação e escolas de esportes",
  "elaboração de programas de computadores, inclusive jogos eletrônicos, desde que desenvolvidos em estabelecimento do optante",
  "licenciamento ou cessão de direito de uso de programas de computação",
  "planejamento, confecção, manutenção e atualização de páginas eletrônicas, desde que realizados em estabelecimento do optante",
  "escritórios de serviços contábeis",
  "serviço de vigilância, limpeza ou conservação",
  "Transporte intermunicipal e interestadual de carga",
  "Outros Serviços - Não Vetados",
  "Ramo Vetado ao SuperSimples",
] as const

const atividade = z.object({ atividade: z.enum(ATIVIDADES_SIMPLES), receitaMensal: dinheiro })

const baseRegime = {
  atividades: z.array(atividade).max(12).default([]),
}

const presumidoReal = {
  ...baseRegime,
  aliquotaIss: fracao(0.05),
  icmsVendasSulSudeste: dinheiro,
  icmsVendasNorteNordeste: dinheiro,
  icmsComprasSulSudeste: dinheiro,
  icmsComprasNorteNordeste: dinheiro,
}

export const regimeTributarioSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("MEI"), ocupacao: texto, ...baseRegime }),
  z.object({ tipo: z.literal("SIMPLES"), ...baseRegime }),
  z.object({ tipo: z.literal("PRESUMIDO"), ...presumidoReal }),
  z.object({ tipo: z.literal("REAL"), ...presumidoReal }),
])

const financiamentoCarencia = z.object({
  valor: dinheiro,
  carencia: inteiro,
  prazo: inteiro,
  juros: fracao(0.0079),
  iof: fracao(0.015),
  tarifas: dinheiro,
})

const financiamentoSimples = z.object({
  valor: dinheiro,
  prazo: inteiro,
  juros: fracao(0.0079),
  tarifas: dinheiro,
})

export const financiamentosSchema = z
  .object({
    principal: financiamentoCarencia.prefault({}),
    fin2: financiamentoSimples.prefault({}),
    fin3: financiamentoSimples.prefault({}),
    outros: z.object({ valor: dinheiro, parcela: dinheiro }).prefault({}),
  })
  .prefault({})

const INDICE_ANO_1 = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 0.7, 0.8, 0.9, 1, 1.1, 1.2]

const anoSazonal = z.object({
  estagio: z.array(z.union([z.number().nonnegative(), z.literal("NA")])).length(12).default(Array(12).fill(1)),
  indice: z.array(z.number().nonnegative()).length(12).default(INDICE_ANO_1),
  variacaoCustoFixo: z.number().min(-1).default(0),
})

export const sazonalidadeSchema = z
  .object({ anos: z.array(anoSazonal).length(5).default(() => Array.from({ length: 5 }, () => anoSazonal.parse({}))) })
  .prefault({})

export const indicadoresSchema = z
  .object({
    diasUteis: z.number().int().min(1).max(31).default(25),
    tma: fracao(0.1135),
    lucroDesejado: dinheiro,
    acrescimoPreco: fracao(0.1),
    descontoPolitica: fracao(0.1),
    realizacaoPrevisto: z.array(z.number().nonnegative()).length(4).default([0.05, 0.5, 1, 1.5]),
    capitalGiro: z.enum(["CICLO_FINANCEIRO", "SALDO_BALANCO"]).default("CICLO_FINANCEIRO"),
  })
  .prefault({})

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato aaaa-mm-dd")
const doisDigitos = (n: number) => String(n).padStart(2, "0")
const hoje = () => {
  const d = new Date()
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`
}

export const financeiroSchema = z
  .object({
    dataInicio: dataIso.default(hoje),
    investimentoFixo: investimentoFixoSchema,
    prazosEstoques: prazosEstoquesSchema,
    faturamento: faturamentoSchema,
    maoDeObra: maoDeObraSchema,
    custosFixos: custosFixosSchema,
    outrosCustosVariaveis: outrosCustosVariaveisSchema,
    regimeTributario: regimeTributarioSchema.default({ tipo: "SIMPLES", atividades: [] }),
    financiamentos: financiamentosSchema,
    sazonalidade: sazonalidadeSchema,
    indicadores: indicadoresSchema,
  })
  .prefault({})

