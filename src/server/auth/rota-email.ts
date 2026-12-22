import { z } from "zod"
import { criarDb, type Db } from "@/server/db/cliente"
import { traduzirConexao } from "@/server/plan-repository"
import { comTratamentoDeBanco } from "@/server/respostas-api"
import { lerConfigAuth, type ConfigAuth } from "./config"
import { origemPermitida, origemRecusada } from "./origem"

export const emailSchema = z.string().trim().toLowerCase().max(255).pipe(z.email())

type Contexto<T> = { dados: T; db: Db; config: ConfigAuth & { resendApiKey: string } }

// Parte comum das duas rotas da entrada por e-mail. Sem a chave do Resend elas não existem.
export async function rotaEmail<T>(
  request: Request,
  esquema: z.ZodType<T>,
  erroDeFormato: string,
  tarefa: (contexto: Contexto<T>) => Promise<Response>,
): Promise<Response> {
  const resposta = await comTratamentoDeBanco(async () => {
    const config = lerConfigAuth()
    if (!config?.resendApiKey) return new Response(null, { status: 404 })
    if (!origemPermitida(request, config.appUrl)) return origemRecusada()
    const lido = esquema.safeParse(await request.json().catch(() => null))
    if (!lido.success) return Response.json({ erro: erroDeFormato }, { status: 400 })
    const contexto = { dados: lido.data, db: criarDb(config.databaseUrl), config: { ...config, resendApiKey: config.resendApiKey } }
    return traduzirConexao(tarefa(contexto))
  })
  resposta.headers.set("Cache-Control", "no-store")
  return resposta
}
