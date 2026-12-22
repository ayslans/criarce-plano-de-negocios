import { lerConfigAuth } from "@/server/auth/config"
import { COOKIE_SESSAO, lerCookie, montarCookie } from "@/server/auth/cookies"
import { encerrarSessao } from "@/server/auth/sessoes"
import { criarDb } from "@/server/db/cliente"
import { traduzirConexao } from "@/server/plan-repository"
import { comTratamentoDeBanco } from "@/server/respostas-api"

export async function POST(request: Request) {
  const config = lerConfigAuth()
  const token = lerCookie(request, COOKIE_SESSAO)
  const resposta = await comTratamentoDeBanco(async () => {
    const saida = new Response(null, { status: 204 })
    if (!config || !token) return saida
    // O cookie só sai depois da sessão: com o banco fora do ar, o 503 o mantém e a pessoa pode tentar de novo.
    await traduzirConexao(encerrarSessao(criarDb(config.databaseUrl), token))
    saida.headers.set("Set-Cookie", montarCookie(COOKIE_SESSAO, "", { maxAge: 0, path: "/", seguro: config.cookieSeguro }))
    return saida
  })
  resposta.headers.set("Cache-Control", "no-store")
  return resposta
}
