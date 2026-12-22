import { lerConfigAuth } from "@/server/auth/config"
import { assinar, COOKIE_OAUTH, montarCookie, VALIDADE_OAUTH_S } from "@/server/auth/cookies"
import { urlDeAutorizacao } from "@/server/auth/google"
import { gerarPkce, gerarState } from "@/server/auth/pkce"

export function GET() {
  const headers = new Headers({ "Cache-Control": "no-store" })
  const config = lerConfigAuth()
  if (!config) {
    headers.set("Location", "/planos")
    return new Response(null, { status: 302, headers })
  }

  const state = gerarState()
  const { verifier, challenge } = gerarPkce()
  headers.set("Location", urlDeAutorizacao(config, state, challenge))
  headers.set(
    "Set-Cookie",
    montarCookie(COOKIE_OAUTH, assinar({ state, verifier }, config.segredoSessao), {
      maxAge: VALIDADE_OAUTH_S,
      path: "/auth/google",
      seguro: config.cookieSeguro,
    }),
  )
  return new Response(null, { status: 302, headers })
}
