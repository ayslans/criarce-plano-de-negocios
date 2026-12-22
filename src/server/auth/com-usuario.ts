import { criarDb } from "@/server/db/cliente"
import { BancoIndisponivelError, traduzirConexao } from "@/server/plan-repository"
import { comTratamentoDeBanco, semMensagem } from "@/server/respostas-api"
import { lerConfigAuth } from "./config"
import { lerCookie } from "./cookies"
import { origemPermitida, origemRecusada } from "./origem"
import { usuarioDaSessao } from "./sessoes"
import { COOKIE_SESSAO, lerCookie } from "./cookies"
import { acessoDaSessao, type Acesso } from "./sessoes"

// `acesso` null só existe com o login desativado.
export async function comUsuario(request: Request, tarefa: (acesso: Acesso | null) => Promise<Response>): Promise<Response> {
  const resposta = await comTratamentoDeBanco(async () => {
    const config = lerConfigAuth()
    if (!config) return tarefa(null)
    if (!origemPermitida(request, config.appUrl)) return origemRecusada()

    const token = lerCookie(request, "sessao", config.cookieSeguro)
    let usuarioId: string | null = null
    const token = lerCookie(request, COOKIE_SESSAO)
    let acesso: Acesso | null = null
    try {
      if (token) acesso = await traduzirConexao(acessoDaSessao(criarDb(config.databaseUrl), token))
    } catch (erro) {
      if (erro instanceof BancoIndisponivelError) throw erro
      console.error("Erro inesperado ao ler a sessão", semMensagem(erro))
      return Response.json({ erro: "Não foi possível confirmar seu acesso. Tente novamente em instantes." }, { status: 500 })
    }
    return acesso ? tarefa(acesso) : Response.json({ erro: "Entre para continuar." }, { status: 401 })
  })
  resposta.headers.set("Cache-Control", "no-store")
  return resposta
}
