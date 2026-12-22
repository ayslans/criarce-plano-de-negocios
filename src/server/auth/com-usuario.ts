import { criarDb } from "@/server/db/cliente"
import { BancoIndisponivelError, traduzirConexao } from "@/server/plan-repository"
import { comTratamentoDeBanco, semMensagem } from "@/server/respostas-api"
import { lerConfigAuth } from "./config"
import { COOKIE_SESSAO, lerCookie } from "./cookies"
import { usuarioDaSessao } from "./sessoes"

// `usuarioId` null só existe com o login desativado.
export function comUsuario(request: Request, tarefa: (usuarioId: string | null) => Promise<Response>): Promise<Response> {
  return comTratamentoDeBanco(async () => {
    const config = lerConfigAuth()
    if (!config) return tarefa(null)

    const token = lerCookie(request, COOKIE_SESSAO)
    let usuarioId: string | null = null
    try {
      if (token) usuarioId = await traduzirConexao(usuarioDaSessao(criarDb(config.databaseUrl), token))
    } catch (erro) {
      if (erro instanceof BancoIndisponivelError) throw erro
      console.error("Erro inesperado ao ler a sessão", semMensagem(erro))
      return Response.json({ erro: "Não foi possível confirmar seu acesso. Tente novamente em instantes." }, { status: 500 })
    }
    return usuarioId ? tarefa(usuarioId) : Response.json({ erro: "Entre para continuar." }, { status: 401 })
  })
}
