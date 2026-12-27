"use client"

import { TelaAdministracao } from "@/features/administracao/components/TelaAdministracao"
import type { AcoesAdministracao, DadosAdministracao } from "@/features/administracao/tipos"
import { FASES } from "@/features/jornada/fases"
import { startupsPorNome } from "@/features/prototipo/startups"
import { acoesConvite, convitesDeExemplo } from "@/features/prototipo/convites"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { concluirFase, definirMentoria, desfazerFase, encerrarAcesso, usePrototipo } from "@/features/prototipo/store"
import type { StartupId } from "@/features/prototipo/tipos"

const { id, nome } = USUARIOS.find((u) => u.papel === "mentor")!
const helena = { id, nome }
const rafael = USUARIOS.find((u) => u.papel === "criarce")!.nome

// Uma startup tem no máximo um vínculo: o id dela serve aos três.
const acoes: AcoesAdministracao = {
  ...acoesConvite,
  vincular: async (_, startup) => definirMentoria(startup as StartupId, true),
  encerrarVinculo: async (startup) => definirMentoria(startup as StartupId, false),
  encerrarAcesso: async () => encerrarAcesso(),
  concluirFase: async (startup, fase) => concluirFase(startup as StartupId, fase),
  desfazerFase: async (startup, fase) => desfazerFase(startup as StartupId, fase),
}

export function AdministracaoDoPrototipo() {
  const { startups: jornadas, equipes, mentoraAtiva, conclusoes } = usePrototipo()
  const startups = startupsPorNome(jornadas).flatMap(({ id, nome }) => {
    const equipe = equipes[id]
    if (!equipe) return []
    const vinculada = equipe.mentoria && mentoraAtiva
    const fases = FASES.flatMap(({ documento }, i) => {
      const concluidaEm = conclusoes[id][i + 1] ?? null
      return documento ? [] : [{ numero: i + 1, concluidaEm, por: concluidaEm && rafael }]
    })
    return [{ id, nome, pessoas: equipe.colega ? 2 : 1, mentor: vinculada ? helena : null, vinculoId: vinculada ? id : null, fases }]
  })
  const dados: DadosAdministracao = {
    convites: convitesDeExemplo(),
    emailConfigurado: true,
    mentores: [{ ...helena, email: "helena@exemplo.com", ativo: mentoraAtiva, startups: startups.filter(({ mentor }) => mentor).length }],
    startups,
  }
  return <TelaAdministracao dados={dados} acoes={acoes} />
}
