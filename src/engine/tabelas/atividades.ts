import type { ATIVIDADES_SIMPLES } from "@/features/financeiro/schema"
import type { Financeiro } from "@/types/business-plan"
import { TABELAS_ALIQUOTAS, type AnexoLc123, type ColunaPresumido, type TabelaSimples } from "./aliquotas"

export type Anexo = AnexoLc123 | "VETADO"
export type AtividadeSimples = (typeof ATIVIDADES_SIMPLES)[number]

/** Aliquotas!O3:P34 (lookup `Atividades`, coluna Anexo). */
export const ANEXO_POR_ATIVIDADE = {
  "Comércio": 1,
  "Indústria": 2,
  "Locação de bens Móveis": 3,
  "creche, pré-escola e estabelecimento de ensino fundamental": 3,
  "agência terceirizada de correios": 3,
  "agência de viagem e turismo": 3,
  "centro de formação de condutores de veículos automotores de transporte terrestre de passageiros e de carga": 3,
  "agência lotérica": 3,
  "serviços de manutenção e reparação de automóveis, caminhões, ônibus, outros veículos pesados, tratores, máquinas e equipamentos agrícolas": 3,
  "serviços de instalação, manutenção e reparação de acessórios para veículos automotores": 3,
  "serviços de manutenção e reparação de motocicletas, motonetas e bicicletas": 3,
  "serviços de instalação, manutenção e reparação de máquinas de escritório e de informática": 3,
  "serviços de reparos hidráulicos, elétricos, pintura e carpintaria em residências ou estabelecimentos civis ou empresariais, bem como manutenção e reparação de aparelhos eletrodomésticos": 3,
  "serviços de instalação e manutenção de aparelhos e sistemas de ar condicionado, refrigeração, ventilação, aquecimento e tratamento de ar em ambientes controlados": 3,
  "veículos de comunicação, de radiodifusão sonora e de sons e imagens, e mídia externa": 3,
  "construção de imóveis e obras de engenharia em geral, inclusive sob a forma de subempreitada": 4,
  "transporte municipal de passageiros": 4,
  "empresas montadoras de estandes para feiras": 5,
  "escolas livres, de línguas estrangeiras, artes, cursos técnicos e gerenciais": 3,
  "produção cultural e artística": 4,
  "produção cinematográfica e de artes cênicas": 3,
  "cumulativamente administração e locação de imóveis de terceiros": 5,
  "academias de dança, de capoeira, de ioga e de artes marciais": 5,
  "academias de atividades físicas, desportivas, de natação e escolas de esportes": 5,
  "elaboração de programas de computadores, inclusive jogos eletrônicos, desde que desenvolvidos em estabelecimento do optante": 5,
  "licenciamento ou cessão de direito de uso de programas de computação": 5,
  "planejamento, confecção, manutenção e atualização de páginas eletrônicas, desde que realizados em estabelecimento do optante": 5,
  "escritórios de serviços contábeis": 3,
  "serviço de vigilância, limpeza ou conservação": 5,
  "Transporte intermunicipal e interestadual de carga": 5,
  "Outros Serviços - Não Vetados": 3,
  "Ramo Vetado ao SuperSimples": "VETADO",
} as const satisfies Record<AtividadeSimples, Anexo>

export interface FlagsRegime {
  esimples: boolean
  eei: boolean
  epresumido: boolean
  ereal: boolean
  eanexo3: boolean
  eanexo4: boolean
  eanexo5: boolean
  eind: boolean
  ecom: boolean
  evetado: boolean
}

/** Coluna `Tabela` (Aliquotas!Q3:Q34) por anexo. Anexo V fica fora: ver `tabelaSimples`. */
const TABELA_POR_ANEXO = { 1: "Tab1Com", 2: "Tab2Ind", 3: "Tab3Serv", 4: "Tab4Serv" } as const satisfies Record<
  Exclude<Anexo, 5 | "VETADO">,
  TabelaSimples
>

/**
 * Tabela do Simples lida por `INDIRECT` em ImpostoDetalhado!E4:E15. Anexo V devolve `null`: Aliquotas!Q20:Q32 gera
 * "Tab5030", "Tab5040", "Tab5030035" ou "Tab5035040", que não são nomes definidos (os nomes são `_Tab5030` etc.),
 * e o `VLOOKUP` dá erro no Excel. O motor usa então `resolverAnexoV`. Atividade vetada (TabPres) também devolve `null`;
 * nunca é lida, pois o veto vem antes.
 */
export function tabelaSimples(atividade: AtividadeSimples): TabelaSimples | null {
  const anexo = ANEXO_POR_ATIVIDADE[atividade]
  return anexo === 5 || anexo === "VETADO" ? null : TABELA_POR_ANEXO[anexo]
}

const VIGILANCIA_LIMPEZA: AtividadeSimples = "serviço de vigilância, limpeza ou conservação"
const TRANSPORTE_CARGA: AtividadeSimples = "Transporte intermunicipal e interestadual de carga"

/**
 * Anexo da LC 123/2006 para as atividades que a planilha põe no anexo V (C-TRB-04). Vigilância e limpeza são do Anexo IV
 * (art. 18, § 5º-C, VI); transporte de carga é do III (§ 5º-E), sem a troca de ISS por ICMS; as demais seguem o fator r.
 */
export function resolverAnexoV(atividade: AtividadeSimples, fatorR: number): 3 | 4 | 5 {
  if (atividade === VIGILANCIA_LIMPEZA) return 4
  return atividade === TRANSPORTE_CARGA || fatorR >= TABELAS_ALIQUOTAS.fatorR ? 3 : 5
}

/** Anexo da LC 123/2006 de qualquer atividade: o da planilha, com o anexo V dela resolvido por `resolverAnexoV`. */
export function anexoLegal(atividade: AtividadeSimples, fatorR: number): AnexoLc123 | null {
  const anexo = ANEXO_POR_ATIVIDADE[atividade]
  if (anexo === "VETADO") return null
  return anexo === 5 ? resolverAnexoV(atividade, fatorR) : anexo
}

/** Simples com contribuição patronal fora do DAS (LC 123/2006, art. 13, VI): só o Anexo IV, não o V como na planilha. */
export const patronalForaDoDas = (f: Financeiro) =>
  f.regimeTributario.atividades.some(
    ({ atividade }) => ANEXO_POR_ATIVIDADE[atividade] === 4 || atividade === VIGILANCIA_LIMPEZA,
  )

/** Exceções da coluna `Coluna` (Aliquotas!R20 e R32) à regra por anexo de `colunaPresumido`. */
const COLUNA_PRESUMIDO_EXCECOES: Partial<Record<AtividadeSimples, ColunaPresumido>> = {
  "empresas montadoras de estandes para feiras": 5,
  "Transporte intermunicipal e interestadual de carga": 2,
}

/**
 * Aliquotas!R3:R34: coluna de TabPres usada pelo Lucro Presumido (ImpostoDetalhado!H4:K15).
 * Anexos I e II usam 2, anexo III usa 3 (coluna D vazia, alíquota 0), anexos IV, V e vetado usam 4, com as exceções acima.
 */
export function colunaPresumido(atividade: AtividadeSimples): ColunaPresumido {
  const excecao = COLUNA_PRESUMIDO_EXCECOES[atividade]
  if (excecao) return excecao
  const anexo = ANEXO_POR_ATIVIDADE[atividade]
  if (anexo === 1 || anexo === 2) return 2
  return anexo === 3 ? 3 : 4
}

/** ImpostoDetalhado!L4:L15: sem ISS para Aliquotas!O3, O4, O5 e O32. */
const SEM_ISS: readonly AtividadeSimples[] = [
  "Comércio",
  "Indústria",
  "Locação de bens Móveis",
  "Transporte intermunicipal e interestadual de carga",
]
export const pagaIss = (atividade: AtividadeSimples) => !SEM_ISS.includes(atividade)

/**
 * Aliquotas!O37:O44, O46 e O47 (O45 é `CalcR`; O36, "indústria e comércio", não é lido por nenhuma fórmula portada).
 * As flags de anexo valem para qualquer regime, pois TributosSimples!B12:B23 alimenta todos.
 */
export function flagsRegime(f: Financeiro): FlagsRegime {
  const { tipo, atividades } = f.regimeTributario
  const anexos = atividades.map((a) => ANEXO_POR_ATIVIDADE[a.atividade])
  const tem = (anexo: Anexo) => anexos.includes(anexo)
  return {
    esimples: tipo === "SIMPLES",
    eei: tipo === "MEI",
    epresumido: tipo === "PRESUMIDO",
    ereal: tipo === "REAL",
    eanexo3: tem(3),
    eanexo4: tem(4),
    eanexo5: tem(5),
    eind: tem(2),
    ecom: tem(1),
    evetado: tem("VETADO"),
  }
}
