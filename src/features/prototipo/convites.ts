import type { AcoesConvite, Convite, SituacaoConvite } from "@/features/convite/enviados"
import { hojeMais } from "@/features/prototipo/dados-iniciais"
import { AvisoError } from "@/lib/api"

export const NENHUM_EMAIL = "No protótipo, nenhum e-mail é enviado."

// Como falha da ação, o aviso aparece junto do campo ou do botão, e a tela não diz que o convite foi enviado.
const semEnvio = async () => {
  throw new AvisoError(NENHUM_EMAIL)
}

export const acoesConvite: AcoesConvite = { convidar: semEnvio, reenviar: semEnvio, cancelar: semEnvio }

// Meio-dia local: só com a data, `new Date` a leria em UTC, e no Brasil apareceria o dia anterior.
const dia = (dias: number) => `${hojeMais(dias)}T12:00:00`

const convite = (nome: string, situacao: SituacaoConvite, criado: number, encerrado?: number): Convite => ({
  id: nome,
  email: `${nome}@exemplo.com`,
  situacao,
  criadoEm: dia(criado),
  validoAte: dia(criado + 7),
  encerradoEm: encerrado === undefined ? null : dia(encerrado),
})

/** Convites a mentores, um em cada situação. */
export const convitesDeExemplo = (): Convite[] => [
  convite("eletronica", "pendente", -1),
  convite("negocios", "nao-enviado", -1),
  convite("design", "vencido", -14),
  convite("mecanica", "cancelado", -7, -5),
  convite("helena", "aceito", -5, -3),
]
