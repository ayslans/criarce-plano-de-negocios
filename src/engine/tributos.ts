import type { Financeiro } from "@/types/business-plan"
import { soma } from "./soma"
import {
  TABELAS_ALIQUOTAS as T, TETO_ISS_ANEXO3, anexosLc123DoAno, cppLc123DoAno, type AnexoLc123, type ClasseMei, type FaixaSimples,
} from "./tabelas/aliquotas"
import {
  type FlagsRegime, anexoLegal, colunaPresumido, flagsRegime, pagaIss, patronalForaDoDas, resolverAnexoV, tabelaSimples,
} from "./tabelas/atividades"
import { OCUPACOES_MEI } from "./tabelas/ocupacoes-mei"

/** Entradas vindas dos outros módulos do motor (nomes definidos da planilha). */
export interface BaseTributos {
  /** Nome `Faturamento` (Faturamento!F11). */
  faturamento: number
  /** Faturamento!F9 (vendas de produtos), base de ICMS e IPI em TributosPres. */
  vendasProdutos: number
  /** Nome `CMV`. */
  cmv: number
  /** Nome `CDS`. `CDT` = CMV + CDS (Faturamento!E11). */
  cds: number
  /** Nome `Folha` (MaodeObra!D21). */
  folha: number
  /** Nome `ProLabore` = CustoFixo!D10, isto é, o pró-labore já com o INSS (`proLaboreComInss`). */
  proLabore: number
  /** CustoFixo!D62 (também o nome `Despesas`). */
  custosFixos: number
  /** Nome `Financ.Parcela` (Financiamento!C115). */
  parcelaFinanciamento: number
}

export interface EncargosTributos {
  inss: number
  sesi: number
  senai: number
  sebrae: number
  incra: number
  fgts: number
  acidente: number
  salarioEducacao: number
  total: number
}

interface Impostos {
  ir: number
  csll: number
  cofins: number
  pis: number
  ipi: number
  icms: number
  iss: number
}

/** Uma coluna de Tributos!C:I. Texto (veto) na linha 11 vira `vetado`, com o texto em `motivo`. */
export type ColunaTributos =
  | (Impostos & {
      totalImpostos: number
      percentual: number | null
      encargos: EncargosTributos
      totalGeral: number
      vetado: false
    })
  | { vetado: true; motivo: string }

export interface Tributos {
  mei: ColunaTributos
  simples: ColunaTributos
  presumido: ColunaTributos
  real: ColunaTributos
  escolhido: ColunaTributos
  /** Valores lidos por DRE!E16 (federais), E17 (ICMS), E18 (ISS), E52 (IRPJ) e E53 (CSLL). */
  dre: { federais: number; icms: number; iss: number; irpj: number; csll: number }
  /** `dre.federais` com as alíquotas do ano de cada mês da projeção. O primeiro mês é igual a `dre.federais`. */
  federaisPorMes: number[]
}

/** Colunas do simulador, sem os valores derivados do regime escolhido. */
type ColunasRegime = Pick<Tributos, "mei" | "simples" | "presumido" | "real">

/** Tributos!C11 e E11: textos exatos do Excel (com os 14 espaços). */
export const MOTIVO_LIMITE_MEI = "FATURAMENTO EXCEDE O PERMITIDO              R$ 81.000,00 AO ANO"
export const MOTIVO_LIMITE_SIMPLES = "FATURAMENTO EXCEDE O PERMITIDO              R$ 4.800.000,00 AO ANO"
export const MOTIVO_ATIVIDADE_VETADA = "Atividade Vetada"

const SEM_IMPOSTOS: Impostos = { ir: 0, csll: 0, cofins: 0, pis: 0, ipi: 0, icms: 0, iss: 0 }
const SEM_ENCARGOS = { inss: 0, sesi: 0, senai: 0, sebrae: 0, incra: 0, fgts: 0, acidente: 0, salarioEducacao: 0 }

const vetado = (motivo: string): ColunaTributos => ({ vetado: true, motivo })

/** Linhas 19, 20, 31 e 33 de Tributos. `totalGeral` padrão é `SUM(x19, x31)`; o MEI passa o seu (C33 = C11). */
function coluna(
  impostos: Impostos,
  encargos: Omit<EncargosTributos, "total">,
  faturamento: number,
  totalGeral?: number,
): ColunaTributos {
  const totalImpostos = soma(Object.values(impostos))
  const totalEncargos = soma(Object.values(encargos))
  return {
    ...impostos,
    totalImpostos,
    percentual: faturamento === 0 ? null : totalImpostos / faturamento,
    encargos: { ...encargos, total: totalEncargos },
    totalGeral: totalGeral ?? totalImpostos + totalEncargos,
    vetado: false,
  }
}

/** Tributos!G23:G30 e I23:I30 (Presumido e Real). */
function encargosNormais({ folha, proLabore }: BaseTributos) {
  const e = T.encargos
  return {
    inss: (folha + proLabore) * e.inss,
    sesi: folha * e.sesi,
    senai: folha * e.senai,
    sebrae: folha * e.sebrae,
    incra: folha * e.incra,
    fgts: folha * e.fgts,
    acidente: folha * e.acidente,
    salarioEducacao: folha * e.salarioEducacao,
  }
}

// ---------- MEI ----------

const CLASSE_POR_OCUPACAO = new Map<string, ClasseMei>()
for (const [ocupacao, classe] of OCUPACOES_MEI) {
  const chave = ocupacao.toLowerCase()
  if (!CLASSE_POR_OCUPACAO.has(chave)) CLASSE_POR_OCUPACAO.set(chave, classe)
}

/**
 * ImpostoDetalhado!C38: DAS mensal pela classe da ocupação (`VLOOKUP` exato, sem distinção de maiúsculas).
 * `ecombinado` (TributosEI!C14) não está no modelo de domínio, então o valor COMBINADO nunca é usado.
 */
function dasMei(f: Financeiro): number | null {
  const regime = f.regimeTributario
  const ocupacao = regime.tipo === "MEI" ? regime.ocupacao : ""
  const classe = CLASSE_POR_OCUPACAO.get(ocupacao.toLowerCase())
  return classe ? T.mei[classe] : null
}

/** Tributos!C11:C33. */
function calcularMei(f: Financeiro, base: BaseTributos, rbruta: number, flags: FlagsRegime): ColunaTributos {
  if (rbruta > T.limiteEI) return vetado(MOTIVO_LIMITE_MEI)
  const das = dasMei(f)
  if (das === null) return vetado(MOTIVO_ATIVIDADE_VETADA)
  const { folha, proLabore } = base
  const anexo4ou5 = flags.eanexo4 || flags.eanexo5
  const encargos = {
    ...SEM_ENCARGOS,
    fgts: flags.evetado ? 0 : folha * T.encargosMei.fgts,
    acidente: anexo4ou5 ? (folha + proLabore) * T.encargosMei.acidente : 0,
  }
  return coluna({ ...SEM_IMPOSTOS, ir: das }, encargos, base.faturamento, das)
}

// ---------- Simples ----------

/** `VLOOKUP(Rbruta, tabela, n, 1)`: última faixa com início <= Rbruta. */
const faixaPara = (faixas: readonly FaixaSimples[], rbruta: number) => faixas.findLast((faixa) => faixa.de <= rbruta) ?? faixas[0]

/** Alíquota efetiva (LC 123/2006, art. 18, § 1º-A): `(RBT12 x alíquota - dedução) / RBT12`; sem receita, a nominal. */
const aliquotaEfetiva = ({ aliquota, deducao }: FaixaSimples, rbruta: number) =>
  rbruta === 0 ? aliquota : aliquota - deducao / rbruta

/** CPP dentro do DAS como fração da receita da atividade. */
function aliquotaCpp(anexo: AnexoLc123, rbruta: number, ano: number): number {
  const faixas = anexosLc123DoAno(ano)[anexo]
  const faixa = faixaPara(faixas, rbruta)
  const indice = faixas.indexOf(faixa)
  const efetiva = aliquotaEfetiva(faixa, rbruta)
  const { reparticao, tetoIss } = cppLc123DoAno(ano)
  const { faixa: faixaDoTeto, efetivaAcimaDe } = TETO_ISS_ANEXO3
  if (tetoIss && anexo === 3 && indice === faixaDoTeto && efetiva > efetivaAcimaDe) return (efetiva - tetoIss.iss) * tetoIss.cpp
  return efetiva * reparticao[anexo][indice]
}

/**
 * CPP mensal dentro do DAS, com as atividades sujeitas ao fator r no Anexo III. O anexo depende do fator r, que depende
 * da CPP, que depende do anexo: partir do III resolve o ciclo, e ele só vale se a razão chegar a 28% com a própria CPP.
 * Sem receita bruta a CPP é 0, mesmo com receita informada na atividade: sozinha, ela levaria ao Anexo III sem folha.
 */
function cppNoDas(f: Financeiro, rbruta: number, ano: number): number {
  if (rbruta === 0) return 0
  return soma(
    f.regimeTributario.atividades.map(({ atividade, receitaMensal }) => {
      const anexo = anexoLegal(atividade, T.fatorR)
      return anexo === null ? 0 : receitaMensal * aliquotaCpp(anexo, rbruta, ano)
    }),
  )
}

/**
 * Média mensal de 13º (1/12) e do terço de férias (1/3 de 1/12) sobre o salário. O salário do mês de férias já está nas 12
 * folhas do ano. O pró-labore não gera nenhum dos dois.
 */
const DECIMO_TERCEIRO_E_FERIAS = 1 / 12 + 1 / 36

/**
 * Fator r (LC 123/2006, art. 18, § 24; Resolução CGSN 140/2018, art. 26): folha com 13º e férias, o FGTS sobre ela,
 * pró-labore bruto e a CPP de dentro do DAS sobre a receita. Receita 0 com folha dá Infinity (Anexo III) e sem folha dá
 * NaN (Anexo V), como na Resolução CGSN 140/2018, art. 26, § 6º.
 * shortcut: não soma a CPP paga fora do DAS quando há também atividade do Anexo IV; pode indicar o Anexo V perto de 28%.
 * shortcut: 13º e férias entram pela média de um ano completo desde o primeiro mês; no primeiro ano, antes de serem pagos,
 * pode indicar o Anexo III perto de 28%.
 */
const calcularFatorR = (f: Financeiro, { folha, faturamento }: BaseTributos, cpp: number) =>
  (folha * (1 + DECIMO_TERCEIRO_E_FERIAS) * (1 + T.encargos.fgts) + f.maoDeObra.proLabore + cpp) / faturamento

/**
 * ImpostoDetalhado!F16 = soma de `receita x alíquota - dedução / 12` por atividade. No anexo V a planilha dá #REF!: vale
 * a alíquota efetiva da LC 123/2006 (art. 18, § 1º-A), `(RBT12 x alíquota - dedução) / RBT12`.
 */
function dasSimples(f: Financeiro, base: BaseTributos, rbruta: number, ano: number): number {
  const anexos = anexosLc123DoAno(ano)
  const fatorR = calcularFatorR(f, base, cppNoDas(f, rbruta, ano))
  return soma(
    f.regimeTributario.atividades.map(({ atividade, receitaMensal }) => {
      const tabela = tabelaSimples(atividade)
      if (tabela) {
        const { aliquota, deducao } = faixaPara(T.simples[tabela], rbruta)
        return receitaMensal * aliquota - deducao / 12
      }
      return receitaMensal * aliquotaEfetiva(faixaPara(anexos[resolverAnexoV(atividade, fatorR)], rbruta), rbruta)
    }),
  )
}

/** Tributos!E11:E33. */
function calcularSimples(f: Financeiro, base: BaseTributos, rbruta: number, flags: FlagsRegime, ano: number): ColunaTributos {
  if (rbruta > T.limiteSimples) return vetado(MOTIVO_LIMITE_SIMPLES)
  if (flags.evetado) return vetado(MOTIVO_ATIVIDADE_VETADA)
  const das = dasSimples(f, base, rbruta, ano)
  const { folha, proLabore } = base
  const patronalFora = patronalForaDoDas(f)
  const encargos = {
    ...SEM_ENCARGOS,
    inss: patronalFora ? (folha + proLabore) * T.encargos.inss : 0,
    fgts: folha * T.encargos.fgts,
    acidente: patronalFora ? folha * T.encargos.acidente : 0,
  }
  return coluna({ ...SEM_IMPOSTOS, ir: das }, encargos, base.faturamento)
}

// ---------- Presumido (e ICMS/IPI/ISS, compartilhados com o Real) ----------

const icmsIssDoRegime = (f: Financeiro) => {
  const regime = f.regimeTributario
  if (regime.tipo === "PRESUMIDO" || regime.tipo === "REAL") return regime
  return {
    aliquotaIss: T.issPadrao,
    icmsVendasSulSudeste: 0,
    icmsVendasNorteNordeste: 0,
    icmsComprasSulSudeste: 0,
    icmsComprasNorteNordeste: 0,
  }
}

/** TributosPres!E23 (ICMS devido, pode ser negativo) e E33 (IPI devido). Paraná fixo na linha das vendas e do CMV. */
function icmsIpiDevidos(f: Financeiro, { vendasProdutos, cmv }: BaseTributos) {
  const r = icmsIssDoRegime(f)
  const { debito, credito } = T.icms
  const debitoIcms = vendasProdutos * debito.parana + r.icmsVendasSulSudeste * debito.sulSudeste + r.icmsVendasNorteNordeste * debito.norteNordeste
  const creditoIcms = cmv * credito.parana + r.icmsComprasSulSudeste * credito.sulSudeste + r.icmsComprasNorteNordeste * credito.norteNordeste
  return { icms: debitoIcms - creditoIcms, ipi: vendasProdutos * T.ipi.debito - cmv * T.ipi.credito }
}

/** ImpostoDetalhado!H16:L16 (IRPJ, CSLL, COFINS, PIS e ISS do Presumido por atividade). */
function impostosPorAtividade(f: Financeiro) {
  const { aliquotaIss } = icmsIssDoRegime(f)
  const somaPor = (valor: (a: Financeiro["regimeTributario"]["atividades"][number]) => number) =>
    soma(f.regimeTributario.atividades.map(valor))
  const pres = (tabela: Record<2 | 3 | 4 | 5, number>) => somaPor((a) => tabela[colunaPresumido(a.atividade)] * a.receitaMensal)
  return {
    ir: pres(T.presumido.irpj),
    csll: pres(T.presumido.csll),
    cofins: pres(T.presumido.cofins),
    pis: pres(T.presumido.pis),
    iss: somaPor((a) => (pagaIss(a.atividade) ? a.receitaMensal * aliquotaIss : 0)),
  }
}

/** Tributos!G15:G17 (I15:I17 = G15:G17). */
function ipiIcmsIss(f: Financeiro, base: BaseTributos, flags: FlagsRegime) {
  const { icms, ipi } = icmsIpiDevidos(f, base)
  return { ipi: flags.eind ? Math.max(0, ipi) : 0, icms: Math.max(0, icms), iss: impostosPorAtividade(f).iss }
}

/** Tributos!G11:G33. */
function calcularPresumido(f: Financeiro, base: BaseTributos, flags: FlagsRegime): ColunaTributos {
  const { ir, csll, cofins, pis } = impostosPorAtividade(f)
  return coluna({ ir, csll, cofins, pis, ...ipiIcmsIss(f, base, flags) }, encargosNormais(base), base.faturamento)
}

// ---------- Lucro Real ----------

/**
 * ImpostoDetalhado!F26: base mensal do IRPJ/CSLL. Usa TributosReal!E15 e E25 (PIS/COFINS não cumulativos,
 * com crédito sobre `Despesas` + CDT + ICMS e IPI devidos) e os valores brutos (sem piso 0) de ICMS e IPI.
 */
function baseLucroReal(f: Financeiro, base: BaseTributos, receitaAtividades: number) {
  const cdt = base.cmv + base.cds
  const { icms, ipi } = icmsIpiDevidos(f, base)
  const creditavel = base.custosFixos + cdt + icms + ipi
  const naoCumulativo = (aliquota: number) => Math.max(0, base.faturamento * aliquota - creditavel * aliquota)
  const pisCofins = naoCumulativo(T.realCreditos.pis) + naoCumulativo(T.realCreditos.cofins)
  return receitaAtividades - (base.custosFixos + cdt + base.parcelaFinanciamento + pisCofins + icms + ipi)
}

/**
 * Tributos!I11 e I12. A faixa de R$ 240 mil (anual na lei) é comparada com a base mensal. Acima de 240.001 só o
 * excedente é tributado (H24/I24); senão, a base toda (H23/I23), que é `""` (0) quando a base é negativa.
 */
function irCsllReal(baseIr: number) {
  const r = T.real
  if (baseIr > r.faixaExcedente) {
    const excedente = baseIr - r.faixaExcedente
    return { ir: excedente * r.irpjExcedente, csll: excedente * r.csllExcedente }
  }
  return baseIr >= 0 ? { ir: baseIr * r.irpj, csll: baseIr * r.csll } : { ir: 0, csll: 0 }
}

/** Tributos!I11:I33. COFINS e PIS sobre TributosSimples!E24 (soma das receitas das atividades), sem crédito. */
function calcularReal(f: Financeiro, base: BaseTributos, flags: FlagsRegime): ColunaTributos {
  const receitaAtividades = soma(f.regimeTributario.atividades.map((a) => a.receitaMensal))
  const impostos = {
    ...irCsllReal(baseLucroReal(f, base, receitaAtividades)),
    cofins: receitaAtividades * T.real.cofins,
    pis: receitaAtividades * T.real.pis,
    ...ipiIcmsIss(f, base, flags),
  }
  return coluna(impostos, encargosNormais(base), base.faturamento)
}

// ---------- Regime escolhido e DRE ----------

const valor = (c: ColunaTributos, campo: keyof Impostos | "totalImpostos") => (c.vetado ? 0 : c[campo])

/** DRE!E16: MEI usa C11, Simples E19, Presumido SUM(G13:G15), Real SUM(I13:I15). Texto (vetado) vale 0. */
function federais(colunas: ColunasRegime, flags: FlagsRegime) {
  if (flags.eei) return valor(colunas.mei, "ir")
  if (flags.esimples) return valor(colunas.simples, "totalImpostos")
  const c = flags.epresumido ? colunas.presumido : colunas.real
  return valor(c, "cofins") + valor(c, "pis") + valor(c, "ipi")
}

/** DRE!E16:E18, E52 e E53. ICMS e ISS vêm de G16/G17 (iguais a I16/I17) fora de MEI e Simples. */
function valoresDre(colunas: ColunasRegime, flags: FlagsRegime): Tributos["dre"] {
  const simplificado = flags.eei || flags.esimples
  const lucro = flags.epresumido ? colunas.presumido : colunas.real
  return {
    federais: federais(colunas, flags),
    icms: simplificado ? 0 : valor(colunas.presumido, "icms"),
    iss: simplificado ? 0 : valor(colunas.presumido, "iss"),
    irpj: simplificado ? 0 : valor(lucro, "ir"),
    csll: simplificado ? 0 : valor(lucro, "csll"),
  }
}

/**
 * Simulador tributário (aba Tributos) com as quatro colunas e os valores que o DRE lê do regime escolhido.
 * `anos` traz o ano-calendário de cada mês da projeção (`anosDosMeses`). As colunas e o DRE usam o ano do primeiro mês.
 */
export function calcularTributos(f: Financeiro, base: BaseTributos, anos: readonly number[]): Tributos {
  const flags = flagsRegime(f)
  // Nome `Rbruta` = TributosSimples!C8 = Faturamento x 12.
  const rbruta = base.faturamento * 12
  const simplesDoAno = (ano: number) => calcularSimples(f, base, rbruta, flags, ano)
  const colunas = {
    mei: calcularMei(f, base, rbruta, flags),
    simples: simplesDoAno(anos[0]),
    presumido: calcularPresumido(f, base, flags),
    real: calcularReal(f, base, flags),
  }
  const escolhido = { MEI: colunas.mei, SIMPLES: colunas.simples, PRESUMIDO: colunas.presumido, REAL: colunas.real }[
    f.regimeTributario.tipo
  ]
  return {
    ...colunas,
    escolhido,
    dre: valoresDre(colunas, flags),
    federaisPorMes: anos.map((ano) => federais({ ...colunas, simples: simplesDoAno(ano) }, flags)),
  }
}
