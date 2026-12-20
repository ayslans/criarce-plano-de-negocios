import type { Financeiro } from "@/types/business-plan"
import { soma } from "./soma"
import { flagsRegime, patronalForaDoDas } from "./tabelas/atividades"

/** Calculo Encargos!C13:C20, C25:C29, C34:C36 (Lucro Presumido ou Real). */
const ENCARGOS_PRESUMIDO = [0.2, 0.015, 0.01, 0.006, 0.002, 0.08, 0.03, 0.025]
/** Calculo Encargos!C49:C56 (Simples anexos I a III: só FGTS). */
const ENCARGOS_SIMPLES = [0, 0, 0, 0, 0, 0.08, 0, 0]
/** Calculo Encargos!C85:C92 (Simples anexo IV; no MEI, anexos IV e V). */
const ENCARGOS_SIMPLES_IV_V = [0.2, 0, 0, 0, 0, 0.08, 0.03, 0]
/** Provisões (C25:C29, C61:C65, C97:C101) e passivo trabalhista (C34:C36, C70:C72, C106:C108): iguais nas três tabelas. */
const PROVISOES = [0.133, 0.04, 0.0025, 0.0042, 0.0833]
const PASSIVO_TRABALHISTA = [0.004, 0.0217, 0.0067]

const totalTabela = (encargos: number[]) => soma([soma(encargos), soma(PROVISOES), soma(PASSIVO_TRABALHISTA)])

/** Calculo Encargos!C39 (AliquotaMOPres), C75 (AliquotaMOSimples), C112 (AliquotaMOIV). */
export const ALIQUOTA_MO_PRESUMIDO = totalTabela(ENCARGOS_PRESUMIDO)
export const ALIQUOTA_MO_SIMPLES = totalTabela(ENCARGOS_SIMPLES)
export const ALIQUOTA_MO_IV = totalTabela(ENCARGOS_SIMPLES_IV_V)

/** MaodeObra!E9: alíquota manual (ALIQUOTAMO) quando diferente de zero, senão a da tabela do regime. */
export function aliquotaEncargosMaoDeObra(f: Financeiro): number {
  const manual = f.maoDeObra.aliquotaEncargos ?? 0
  if (manual !== 0) return manual
  const { esimples, eei, eanexo4, eanexo5 } = flagsRegime(f)
  if (!esimples && !eei) return ALIQUOTA_MO_PRESUMIDO
  const patronalFora = esimples ? patronalForaDoDas(f) : eanexo4 || eanexo5
  return patronalFora ? ALIQUOTA_MO_IV : ALIQUOTA_MO_SIMPLES
}

export interface Pessoal {
  folha: number
  encargos: number
  totalMaoDeObra: number
  proLabore: number
  proLaboreComInss: number
}

/**
 * MaodeObra!D21 (Folha), F21, G21 e CustoFixo!D10 (nome `ProLabore`).
 * A linha de comissões (MaodeObra!G20) fica fora do total, como na planilha.
 */
export function calcularPessoal(f: Financeiro): Pessoal {
  const { funcionarios, proLabore, aliquotaInssProLabore } = f.maoDeObra
  const aliquota = aliquotaEncargosMaoDeObra(f)
  const folha = soma(funcionarios.map((p) => p.quantidade * p.salario))
  return {
    folha,
    encargos: soma(funcionarios.map((p) => p.quantidade * (p.salario * aliquota))),
    totalMaoDeObra: soma(funcionarios.map((p) => (p.salario + p.salario * aliquota) * p.quantidade)),
    proLabore,
    proLaboreComInss: proLabore * (1 + aliquotaInssProLabore),
  }
}
