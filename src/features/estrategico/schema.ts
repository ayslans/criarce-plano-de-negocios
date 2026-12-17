import { z } from "zod"

const texto = z.string().default("")
const textos = z.array(z.string()).default([])

export const capaSchema = z
  .object({
    empresa: texto,
    cliente: texto,
  })
  .prefault({})

export const sumarioSchema = z
  .object({
    resumoNegocio: texto,
    dadosEmpresarios: texto,
    setor: texto,
    formaJuridica: texto,
    fontesRecursos: texto,
  })
  .prefault({})

export const fofaSchema = z
  .object({
    forcas: textos,
    fraquezas: textos,
    oportunidades: textos,
    ameacas: textos,
  })
  .prefault({})

const posicaoConcorrencia = z.enum(["INFERIOR", "IGUAL", "SUPERIOR"]).nullable().default(null)
const valorAoCliente = z.object({ descricao: texto, posicao: posicaoConcorrencia }).prefault({})

export const POSICIONAMENTOS_PRECO = [
  "PRECO_PREMIUM", "ALTO_VALOR", "SUPER_VALOR",
  "PRECO_EXCESSIVO", "PRECO_MEDIO", "VALOR_BOM",
  "ASSALTO_AO_CLIENTE", "FALSA_ECONOMIA", "ECONOMIA",
] as const

export const CANAIS_DISTRIBUICAO = [
  "ATACADO", "VAREJO_GERAL", "LOJA_PROPRIA", "CATALOGO", "FRANQUIAS",
  "REPRESENTANTES", "VAREJO_ESPECIALIZADO", "INTERNET", "TELEFONE", "OUTROS",
] as const

export const marketingSchema = z
  .object({
    produto: z
      .object({
        qualidade: valorAoCliente,
        imagem: valorAoCliente,
        inovacao: valorAoCliente,
        informacao: valorAoCliente,
        garantia: valorAoCliente,
        conveniencia: valorAoCliente,
        servicos: valorAoCliente,
        outros: valorAoCliente,
      })
      .prefault({}),
    preco: z
      .object({
        posicionamento: z.enum(POSICIONAMENTOS_PRECO).nullable().default(null),
        justificativa: texto,
        condicoesPagamento: texto,
        prazosPagamento: texto,
        dadosCadastrais: texto,
      })
      .prefault({}),
    promocao: z
      .object({
        concursos: texto,
        liquidacoes: texto,
        cartoes: texto,
        brindes: texto,
        eventos: texto,
        parcerias: texto,
        outros: texto,
      })
      .prefault({}),
    comunicacao: z
      .object({
        objetivoMensagem: texto,
        publico: texto,
        panfletos: texto,
        internet: texto,
        catalogos: texto,
        radioTv: texto,
        outdoor: texto,
        revistaJornal: texto,
        outros: texto,
      })
      .prefault({}),
    distribuicao: z
      .object({
        canais: z.array(z.enum(CANAIS_DISTRIBUICAO)).default([]),
        outrosCanais: texto,
        contratoLocacao: texto,
        visibilidade: texto,
        acessibilidade: texto,
        fluxo: texto,
        concorrencia: texto,
        estrategiaDestaque: texto,
      })
      .prefault({}),
    forcaVendas: z
      .object({
        perfil: texto,
        organizacao: texto,
        remuneracao: texto,
        treinamentos: texto,
        aptidoes: texto,
      })
      .prefault({}),
  })
  .prefault({})

export const operacionalSchema = z
  .object({
    capacidadeMaxima: texto,
    volumeInicial: texto,
    estoquesIniciais: texto,
    funcoes: texto,
    layout: z
      .object({
        fluxos: texto,
        espacoUtil: texto,
        disposicaoPostos: texto,
        movimentacao: texto,
        ambiente: texto,
        conforto: texto,
        areasRestritas: texto,
      })
      .prefault({}),
  })
  .prefault({})

export const parecerSchema = z.object({ texto }).prefault({})

