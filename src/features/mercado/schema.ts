import { z } from "zod"

const texto = z.string().default("")

export const CICLOS_VIDA = ["INTRODUCAO", "CRESCIMENTO", "MATURIDADE", "DECLINIO"] as const

export const necessidadesSchema = z
  .object({
    necessidadesClientes: texto,
    descricaoProdutoServico: texto,
    cicloVida: z.enum(CICLOS_VIDA).nullable().default(null),
  })
  .prefault({})

export const segmentacaoSchema = z
  .object({
    geografica: texto,
    demografica: texto,
    cultural: texto,
    psicografica: texto,
    organizacional: texto,
  })
  .prefault({})

export const consumidoresPfSchema = z
  .object({
    idade: texto,
    perfilFamiliar: texto,
    posicaoProfissional: texto,
    poderAquisitivo: texto,
    localResidenciaTrabalho: texto,
    comoSeInforma: texto,
    localCompra: texto,
    importanciaConveniencia: texto,
    beneficiosProcurados: texto,
    precosPraticados: texto,
    estrategiasComunicacao: texto,
    criteriosDecisao: texto,
    quemDecide: texto,
    regularidadeCompra: texto,
    gastoMedio: texto,
  })
  .prefault({})

export const consumidoresPjSchema = z
  .object({
    tamanhoEmpresa: texto,
    posicaoMercado: texto,
    situacaoFinanceira: texto,
    frequenciaCompra: texto,
    tomadorDecisao: texto,
    beneficiosProcurados: texto,
    criteriosDecisao: texto,
    suporteTecnico: texto,
    sazonalidadeGastoMedio: texto,
    canalAtendimento: texto,
  })
  .prefault({})

export const fornecedorSchema = z.object({
  produtoInsumo: texto,
  fornecedores: texto,
  periodicidadeCompra: texto,
  volumesMinimos: texto,
  condicoesPagamentoEntrega: texto,
  outras: texto,
})

export const concorrenteSchema = z.object({
  nome: texto,
  tipo: z.enum(["DIRETO", "INDIRETO"]).default("DIRETO"),
  produtosServicos: texto,
  pontosFortes: texto,
  pontosFracos: texto,
})

export const mercadoSchema = z
  .object({
    necessidades: necessidadesSchema,
    segmentacao: segmentacaoSchema,
    consumidores: z.object({ pf: consumidoresPfSchema, pj: consumidoresPjSchema }).prefault({}),
    fornecedores: z.array(fornecedorSchema).max(19).default([]),
    concorrentes: z.array(concorrenteSchema).max(10).default([]),
  })
  .prefault({})
