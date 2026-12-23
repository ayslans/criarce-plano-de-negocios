/**
 * Constantes da aba `Aliquotas` (e das alíquotas fixas de `TributosPres`/`TributosReal`) usadas pelas fórmulas
 * de tributos, copiadas como estão na planilha. A tabela `EI` (ocupações do MEI) fica em `ocupacoes-mei.ts`.
 */

export type ClasseMei = "COM" | "IND" | "SERV"

export interface FaixaSimples {
  /** Coluna B ("DE / ATÉ"): início da faixa de receita bruta anual. */
  de: number
  /** Coluna C (`VLOOKUP(..., 2, 1)`). */
  aliquota: number
  /** Coluna D (`VLOOKUP(..., 3, 1)`): valor anual a deduzir. */
  deducao: number
}

/** Aliquotas!B4:B9 (B26:B31, B48:B53, B71:B76 e B93:B98 são `=B4`..`=B9`). */
const INICIO_FAIXAS = [0, 360000.01, 720000.01, 1800000.01, 3600000.01, 4800000.01]

const faixas = (aliquotas: number[], deducoes: number[]): FaixaSimples[] =>
  INICIO_FAIXAS.map((de, i) => ({ de, aliquota: aliquotas[i], deducao: deducoes[i] }))

/** Início das faixas na LC 123/2006 (a planilha desloca os inícios uma faixa para cima). */
const INICIO_FAIXAS_LC123 = [0, 180000.01, 360000.01, 720000.01, 1800000.01, 3600000.01]

const faixasLc123 = (aliquotas: number[], deducoes: number[]): FaixaSimples[] =>
  INICIO_FAIXAS_LC123.map((de, i) => ({ de, aliquota: aliquotas[i], deducao: deducoes[i] }))

/**
 * Anexos da LC 123/2006 por ano-calendário. III, IV e V dão o DAS das atividades que a planilha põe no anexo V; todos
 * entram na contribuição patronal do fator r (I e II só para isso). Cada item vale do ano `desde` até o do item seguinte.
 * shortcut: só a redação da LC 155/2016 (2018 em diante); falta a redução da 6ª faixa em 2027 e 2028 (LC 214/2025).
 */
const VIGENCIAS_LC123 = [
  {
    desde: 2018,
    anexos: {
      1: faixasLc123([0.04, 0.073, 0.095, 0.107, 0.143, 0.19], [0, 5940, 13860, 22500, 87300, 378000]),
      2: faixasLc123([0.045, 0.078, 0.1, 0.112, 0.147, 0.3], [0, 5940, 13860, 22500, 85500, 720000]),
      3: faixasLc123([0.06, 0.112, 0.135, 0.16, 0.21, 0.33], [0, 9360, 17640, 35640, 125640, 648000]),
      4: faixasLc123([0.045, 0.09, 0.102, 0.14, 0.22, 0.33], [0, 8100, 12420, 39780, 183780, 828000]),
      5: faixasLc123([0.155, 0.18, 0.195, 0.205, 0.23, 0.305], [0, 4500, 9900, 17100, 62100, 540000]),
    },
  },
]

/**
 * Parcela da CPP (contribuição patronal) no DAS, por anexo e faixa: "Percentual de Repartição dos Tributos" dos anexos
 * da LC 123/2006, redação da LC 155/2016. O Anexo IV não tem CPP no DAS.
 */
export const REPARTICAO_CPP = {
  1: [0.415, 0.415, 0.42, 0.42, 0.42, 0.421],
  2: [0.375, 0.375, 0.375, 0.375, 0.375, 0.235],
  3: [0.434, 0.434, 0.434, 0.434, 0.434, 0.305],
  4: [0, 0, 0, 0, 0, 0],
  5: [0.2885, 0.2785, 0.2385, 0.2385, 0.2385, 0.295],
} as const

/**
 * Nota (*) do Anexo III: o ISS para em 5% da receita. Na 5ª faixa, com alíquota efetiva acima de 14,92537%, a CPP é
 * (alíquota efetiva - 5%) x 65,26%.
 */
export const TETO_ISS_ANEXO3 = { faixa: 4, efetivaAcimaDe: 0.1492537, iss: 0.05, cpp: 0.6526 } as const

/** Anexos vigentes no ano-calendário. Ano anterior à primeira vigência usa a primeira. */
export const anexosLc123DoAno = (ano: number) =>
  (VIGENCIAS_LC123.findLast(({ desde }) => desde <= ano) ?? VIGENCIAS_LC123[0]).anexos

/** TabPres (Aliquotas!B214:F217): índice = coluna do VLOOKUP (2 = C, 3 = D vazia, 4 = E, 5 = F). */
const presumido = (c: number, e: number, f: number): Record<2 | 3 | 4 | 5, number> => ({ 2: c, 3: 0, 4: e, 5: f })

export const TABELAS_ALIQUOTAS = {
  /** Aliquotas!P70 (nome `LimiteEI`): anual, comparado com `Rbruta`. */
  limiteEI: 81000,
  /** Aliquotas!P71 (nome `LimiteSimples`). */
  limiteSimples: 4800000,

  /** Faixas do Simples por nome de tabela (Aliquotas!Q3:Q34 para o anexo; colunas B:D). */
  simples: {
    /** Tab1Com, Aliquotas!B4:D9. */
    Tab1Com: faixas([0.04, 0.073, 0.095, 0.107, 0.143, 0.19], [0, 5940, 13860, 22500, 87300, 378000]),
    /** Tab2Ind, Aliquotas!B26:D31. */
    Tab2Ind: faixas([0.045, 0.078, 0.1, 0.112, 0.147, 0.3], [0, 5940, 13860, 22500, 85500, 720000]),
    /** Tab3Serv, Aliquotas!B71:D76. */
    Tab3Serv: faixas([0.045, 0.09, 0.102, 0.14, 0.22, 0.33], [0, 8100, 12420, 39780, 183780, 828000]),
    /** Tab4Serv, Aliquotas!B93:D98. */
    Tab4Serv: faixas([0.155, 0.18, 0.195, 0.205, 0.23, 0.305], [0, 4500, 9900, 17100, 62100, 540000]),
  },

  /** LC 123/2006, art. 18, §§ 5º-J e 5º-M: a partir desta razão folha / receita vale o Anexo III, abaixo dela o V. */
  fatorR: 0.28,

  /** EI.Valores, Aliquotas!O64:P67: valor mensal do DAS do MEI por classe da ocupação. */
  mei: { COM: 48.7, IND: 48.7, SERV: 52.7, COMBINADO: 53.7 } satisfies Record<ClasseMei | "COMBINADO", number>,

  /** TabEncargos, Aliquotas!C204:C211. */
  encargos: {
    inss: 0.2,
    sesi: 0.015,
    senai: 0.01,
    sebrae: 0.006,
    incra: 0.002,
    fgts: 0.08,
    acidente: 0.03,
    salarioEducacao: 0.025,
  },
  /** Aliquotas!A209 e A210, lidas por Tributos!C28 e C29 (MEI): células vazias, valem 0. */
  encargosMei: { fgts: 0, acidente: 0 },

  /** TabPres, Aliquotas!B214:F217 (linhas IRPJ, CSLL, COFINS, PIS). */
  presumido: {
    irpj: presumido(0.012, 0.024, 0.048),
    csll: presumido(0.0108, 0.0288, 0.0288),
    cofins: presumido(0.03, 0.03, 0.03),
    pis: presumido(0.0065, 0.0065, 0.0065),
  },

  /** Lucro Real, Aliquotas!C230:H233 e ImpostoDetalhado!F27, F31. */
  real: {
    /** C230, C231: alíquotas até a faixa. */
    irpj: 0.15,
    csll: 0.09,
    /** F230, F231: alíquotas sobre o excedente da faixa. */
    irpjExcedente: 0.25,
    csllExcedente: 0.19,
    /** C232 e F233 (I13 usa C232; I14 usa F233). */
    cofins: 0.076,
    pis: 0.0165,
    /** ImpostoDetalhado!F27. */
    faixaAte: 240000,
    /** ImpostoDetalhado!F31 e Aliquotas!G230. */
    faixaExcedente: 240001,
  },

  /** TributosReal!D10, D13 (PIS) e D20, D23 (COFINS): débito e crédito da não cumulatividade. */
  realCreditos: { pis: 0.0165, cofins: 0.076 },

  /** TributosPres!D11:D13 (débito) e D18:D20 (crédito). Paraná fixo na linha 11/18. */
  icms: {
    debito: { parana: 0.18, sulSudeste: 0.12, norteNordeste: 0.07 },
    credito: { parana: 0.12, sulSudeste: 0.12, norteNordeste: 0.17 },
  },
  /** TributosPres!D28 (débito) e D31 (crédito). */
  ipi: { debito: 0.08, credito: 0.08 },

  /** TributosPres!B38 (nome `ISS`), valor padrão da célula de entrada. */
  issPadrao: 0.05,
} as const

export type TabelaSimples = keyof typeof TABELAS_ALIQUOTAS.simples
export type ColunaPresumido = 2 | 3 | 4 | 5
export type AnexosLc123 = ReturnType<typeof anexosLc123DoAno>
