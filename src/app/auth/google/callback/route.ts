import { timingSafeEqual } from "node:crypto"
import { lerConfigAuth, type ConfigAuth } from "@/server/auth/config"
import { abrir, COOKIE_OAUTH, COOKIE_SESSAO, lerCookie, montarCookie } from "@/server/auth/cookies"
import { CodigoInvalidoError, EmailNaoVerificadoError, GoogleIndisponivelError, trocarCodigo } from "@/server/auth/google"
import { criarSessao } from "@/server/auth/sessoes"
import { ContaEmConflitoError, gravarLoginGoogle } from "@/server/auth/usuarios"
import { criarDb } from "@/server/db/cliente"
import { BancoIndisponivelError, traduzirConexao } from "@/server/plan-repository"
import { causaRaiz } from "@/server/respostas-api"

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

async function concluirLogin(request: Request, config: ConfigAuth): Promise<Response> {
  const aoLogin = (erro: string) => redirecionar(new URL(`/entrar?erro=${erro}`, config.appUrl).href)
  const query = new URL(request.url).searchParams
  const erroDoGoogle = query.get("error")
  if (erroDoGoogle) return aoLogin(erroDoGoogle === "access_denied" ? "cancelado" : "tente-novamente")

  const guardado = abrir(lerCookie(request, COOKIE_OAUTH), config.segredoSessao)
  const code = query.get("code")
  if (!guardado || !code || !mesmoState(query.get("state") ?? "", guardado.state))
    return pagina(403, "Não foi possível confirmar este login. Comece de novo pela tela de entrada.")

  try {
    const login = await trocarCodigo(config, code, guardado.verifier)
    const db = criarDb(config.databaseUrl)
    const usuarioId = await traduzirConexao(gravarLoginGoogle(db, login, config.chaveTokens))
    const token = await traduzirConexao(criarSessao(db, usuarioId))
    const resposta = redirecionar(config.appUrl)
    resposta.headers.append("Set-Cookie", montarCookie(COOKIE_SESSAO, token, { maxAge: 604_800, path: "/", seguro: config.cookieSeguro }))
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
    // Só o código: a mensagem do Drizzle traz os parâmetros, e a do Postgres pode citar o valor recebido.
    console.error("Erro inesperado no login", { code: causaRaiz(erro as Error).code })
    return pagina(500, "Não foi possível concluir o login. Tente entrar de novo em instantes.")
  }
}

export async function GET(request: Request) {
  const config = lerConfigAuth()
  const resposta = config ? await concluirLogin(request, config) : new Response(null, { status: 404 })
  // `code` e `state` são de uso único: toda saída apaga o cookie temporário.
  resposta.headers.append("Set-Cookie", montarCookie(COOKIE_OAUTH, "", { maxAge: 0, path: "/auth/google", seguro: config?.cookieSeguro ?? false }))
  resposta.headers.set("Cache-Control", "no-store")
  return resposta
}
