import { useLeitura } from "@/features/conta/leitura"
import { lerStartups } from "@/features/mentor/cliente-mentor"
import { repetirConsulta } from "@/features/plano/cliente-planos"

export const CHAVE_STARTUPS = ["startups-do-mentor"]

/** Relida ao abrir a tela e ao voltar para a aba: o CriarCE muda os vínculos, e as startups enviam. */
export const useStartups = () => useLeitura(CHAVE_STARTUPS, lerStartups, repetirConsulta, { staleTime: 0, refetchOnWindowFocus: true })
