import { NextResponse, type NextRequest } from "next/server"
import { lerConfigAuth } from "@/server/auth/config"
import { nomeDoCookie } from "@/server/auth/cookies"

/** Só confere a presença do cookie, para não mostrar a tela a quem não entrou; quem autoriza é a API. */
export function proxy(request: NextRequest) {
  const config = lerConfigAuth()
  if (!config || request.cookies.has(nomeDoCookie("sessao", config.cookieSeguro))) return NextResponse.next()
  // A origem vem da configuração: atrás do proxy reverso, request.url chega sem a porta pública.
  return NextResponse.redirect(new URL("/entrar", config.appUrl))
}

export const config = { matcher: ["/planos/:path*"] }
