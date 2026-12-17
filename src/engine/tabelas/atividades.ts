import type { ATIVIDADES_SIMPLES } from "@/features/financeiro/schema"
import type { Financeiro } from "@/types/business-plan"

export type Anexo = 1 | 2 | 3 | 4 | 5 | "VETADO"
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

/** Aliquotas!O37:O47. As flags de anexo valem para qualquer regime, pois TributosSimples!B12:B23 alimenta todos. */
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
