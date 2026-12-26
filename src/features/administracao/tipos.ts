import type { AcoesConvite, Convite } from "@/features/convite/enviados"

/** `startups`: quantas a pessoa acompanha agora. */
export type Mentor = { id: string; nome: string; email: string; ativo: boolean; startups: number }

/** As que a equipe do CriarCE registra, também as abertas. */
export type FaseRegistrada = { numero: number; concluidaEm: string | null; por: string | null }

/** `desfeita` nunca vem da API: marca a linha que `comAcionada` mantém. */
export type Startup = {
  id: string
  nome: string
  pessoas: number
  mentor: { id: string; nome: string } | null
  vinculoId: string | null
  fases: FaseRegistrada[]
  desfeita?: boolean
}

export type DadosAdministracao = { convites: Convite[]; emailConfigurado: boolean; mentores: Mentor[]; startups: Startup[] }

export type AcoesAdministracao = AcoesConvite & {
  vincular(mentorId: string, equipeId: string): Promise<void>
  encerrarVinculo(id: string): Promise<void>
  encerrarAcesso(id: string): Promise<void>
  concluirFase(startupId: string, fase: number): Promise<void>
  desfazerFase(startupId: string, fase: number): Promise<void>
}

/** A equipe desfeita sai da leitura. A linha em que a pessoa acabou de agir fica no lugar, para a explicação e o foco não se perderem. */
export function comAcionada(antes: Startup[], lidas: Startup[], id?: string): Startup[] {
  const posicao = antes.findIndex((startup) => startup.id === id)
  if (posicao < 0 || lidas.some((startup) => startup.id === id)) return lidas
  return [...lidas.slice(0, posicao), { ...antes[posicao], mentor: null, vinculoId: null, desfeita: true }, ...lidas.slice(posicao)]
}
