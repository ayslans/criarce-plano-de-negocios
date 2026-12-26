import { SECOES } from "@/features/documentos/secoes"
import type { StartupDoMentor } from "@/features/mentor/cliente-mentor"
import { calcularAvanco } from "@/features/jornada/avanco"
import { faltasDoPlano } from "@/features/plano/completude"
import { nomesDocumento, planoDaStartup, type EquipeDaStartup, type Jornada, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"
import type { BusinessPlan } from "@/types/business-plan"

export const nomeStartup = (id: StartupId, { perfil }: Jornada) => perfil?.startup ?? { marina: "Horta Viva", caio: "Maré Clara" }[id]

/** Na ordem das listas da API. */
export const startupsPorNome = (jornadas: Record<StartupId, Jornada>) =>
  (Object.keys(planoDaStartup) as StartupId[]).map((id) => ({ id, nome: nomeStartup(id, jornadas[id]) })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))

/** Onde cada documento é editado e lido. Fora do plano, é a mesma tela. */
export function enderecos(id: StartupId, tipo: TipoDocumento) {
  const plano = `/planos/${planoDaStartup[id]}`
  return tipo === "plano" ? { editar: `${plano}/capa`, ler: `${plano}/relatorio` } : { editar: `/documentos/${tipo}`, ler: `/documentos/${tipo}` }
}

type Falta = { nome: string; href: string }

export function oQueFalta(tipo: TipoDocumento, jornada: Jornada, plano: BusinessPlan | null): Falta[] {
  if (tipo !== "plano") {
    const { respostas } = jornada.documentos[tipo]
    return SECOES[tipo]
      .filter(({ campo }) => !respostas[campo]?.trim())
      .map(({ campo, titulo }) => ({ nome: titulo, href: `/documentos/${tipo}#${campo}` }))
  }
  return plano ? faltasDoPlano(plano) : []
}

/** Os documentos de uma startup, no formato da API. */
export const documentosPara = ({ documentos }: Jornada, tipos = Object.keys(nomesDocumento) as TipoDocumento[]): StartupDoMentor["documentos"] =>
  tipos.map((tipo) => {
    const { situacao, enviadoEm, pareceres } = documentos[tipo]
    return { tipo, situacao, enviadoEm, prazo: situacao === "ajustes" ? pareceres.at(-1)!.prazo : null }
  })

/** As conclusões são da equipe: sem ela, não contam. */
export const avancoDe = ({ documentos }: Jornada, equipe: EquipeDaStartup | null, conclusoes: Record<number, string>) =>
  calcularAvanco(documentos, equipe ? conclusoes : {})
