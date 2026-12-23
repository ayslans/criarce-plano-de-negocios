import { connection } from "next/server"
import { z } from "zod"
import { paraStartup, STARTUPS_PORTFOLIO, type StartupPortfolio } from "@/features/entrada/startups-portfolio"
import { modoDemo } from "@/features/plano/cliente-planos"
import { lerConfigWeb } from "@/lib/config-web"

export type DadosEntrada = { comEmail: boolean; startups: readonly StartupPortfolio[] }

const PADRAO: DadosEntrada = { comEmail: false, startups: STARTUPS_PORTFOLIO }
const TEMPO_LIMITE_MS = 2000

const esquema = z.object({
  comEmail: z.boolean(),
  startups: z.array(
    // Só nome de arquivo .webp simples: nada de caminho, que viraria URL na página.
    z.object({ nome: z.string(), segmento: z.string(), descricao: z.string(), arquivo: z.string().regex(/^[a-z0-9-]+\.webp$/) }),
  ),
})

/** Startups e login por e-mail, lidos da API a cada requisição; com ela fora, a lista padrão e só o Google. */
export async function dadosDaEntrada(): Promise<DadosEntrada> {
  if (modoDemo) return PADRAO
  // Sem connection() a página seria gerada no build, que não conhece a API.
  await connection()
  const url = new URL("/api/entrada", lerConfigWeb().apiUrl)
  try {
    const resposta = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TEMPO_LIMITE_MS) })
    if (!resposta.ok) return falhar({ status: resposta.status })
    const { comEmail, startups } = esquema.parse(await resposta.json())
    return { comEmail, startups: startups.length > 0 ? startups.map(paraStartup) : STARTUPS_PORTFOLIO }
  } catch (erro) {
    // Só o nome: a mensagem de um JSON inválido traz trechos do corpo.
    return falhar({ nome: erro instanceof Error ? erro.name : "desconhecido" })
  }
}

function falhar(motivo: { status: number } | { nome: string }): DadosEntrada {
  console.error("API indisponível na tela de entrada; usando a lista padrão", motivo)
  return PADRAO
}
