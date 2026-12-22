import { timingSafeEqual } from "node:crypto"
import { lerConfigAuth, type ConfigAuth } from "@/server/auth/config"
import { abrir, lerCookie, montarCookie } from "@/server/auth/cookies"
import { CodigoInvalidoError, EmailNaoVerificadoError, GoogleIndisponivelError, trocarCodigo } from "@/server/auth/google"
import { criarSessao, VALIDADE_SESSAO_S } from "@/server/auth/sessoes"
import { ContaEmConflitoError, gravarLoginGoogle } from "@/server/auth/usuarios"
import { criarDb } from "@/server/db/cliente"
import { BancoIndisponivelError, traduzirConexao } from "@/server/plan-repository"
import { causaRaiz, semMensagem } from "@/server/respostas-api"

const redirecionar = (destino: string) => new Response(null, { status: 302, headers: { Location: destino } })

const pagina = (status: number, mensagem: string) =>
  new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Entrar</title></head><body><p>${mensagem}</p><p><a href="/entrar">Voltar para a entrada</a></p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  )

function mesmoState(recebido: string, esperado: string): boolean {
  const [a, b] = [Buffer.from(recebido), Buffer.from(esperado)]
  return a.length === b.length && timingSafeEqual(a, b)
}

async function concluirLogin(query: URLSearchParams, verifier: string, config: ConfigAuth): Promise<Response> {
  const aoLogin = (erro: string) => redirecionar(new URL(`/entrar?erro=${erro}`, config.appUrl).href)
  const erroDoGoogle = query.get("error")
  if (erroDoGoogle) return aoLogin(erroDoGoogle === "access_denied" ? "cancelado" : "tente-novamente")

  const code = query.get("code")
  if (!code) return pagina(403, "Não foi possível confirmar este login. Comece de novo pela tela de entrada.")

  try {
    const login = await trocarCodigo(config, code, verifier)
    const db = criarDb(config.databaseUrl)
    const usuarioId = await traduzirConexao(gravarLoginGoogle(db, login, config.chaveTokens))
    const token = await traduzirConexao(criarSessao(db, usuarioId))
    const resposta = redirecionar(config.appUrl)
    resposta.headers.append("Set-Cookie", montarCookie("sessao", token, { maxAge: VALIDADE_SESSAO_S, seguro: config.cookieSeguro }))
    return resposta
  } catch (erro) {
    if (erro instanceof CodigoInvalidoError) return aoLogin("tente-novamente")
    if (erro instanceof EmailNaoVerificadoError) return aoLogin("email")
    if (erro instanceof ContaEmConflitoError) return aoLogin("conta")
    if (erro instanceof GoogleIndisponivelError) {
      console.error(erro.message)
      return pagina(502, "O Google não respondeu como esperado. Tente entrar de novo em instantes.")
    }
    if (erro instanceof BancoIndisponivelError) {
      console.error("Banco de dados indisponível", causaRaiz(erro))
      return pagina(503, "O sistema está indisponível no momento. Tente entrar de novo em instantes.")
    }
    console.error("Erro inesperado no login", semMensagem(erro))
    return pagina(500, "Não foi possível concluir o login. Tente entrar de novo em instantes.")
  }
}

async function responder(request: Request, config: ConfigAuth): Promise<Response> {
  const query = new URL(request.url).searchParams
  const guardado = abrir(lerCookie(request, "oauth", config.cookieSeguro), config.segredoSessao)
  // Sem state válido a requisição não pertence ao login em andamento, nem mesmo um `?error=`:
  // o cookie temporário fica, para que um link de outra página não derrube esse login.
  if (!guardado || !mesmoState(query.get("state") ?? "", guardado.state))
    return pagina(403, "Não foi possível confirmar este login. Comece de novo pela tela de entrada.")

  const resposta = await concluirLogin(query, guardado.verifier, config)
  // `code` e `state` são de uso único: depois de conferidos, o cookie temporário é apagado.
  resposta.headers.append("Set-Cookie", montarCookie("oauth", "", { maxAge: 0, seguro: config.cookieSeguro }))
  return resposta
}

export async function GET(request: Request) {
  const config = lerConfigAuth()
  const resposta = config ? await responder(request, config) : new Response(null, { status: 404 })
  resposta.headers.set("Cache-Control", "no-store")
  return resposta
}
