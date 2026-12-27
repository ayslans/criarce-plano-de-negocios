import { NextResponse, type NextRequest } from "next/server"
import { lerConfigWeb, nomeDoCookieDeSessao } from "@/lib/config-web"

/** Só confere a presença do cookie, para não mostrar a tela a quem não entrou; quem autoriza é a API. */
export function proxy(request: NextRequest) {
  const { appUrl, cookieSeguro, loginAtivo } = lerConfigWeb()
  if (!loginAtivo || request.cookies.has(nomeDoCookieDeSessao(cookieSeguro))) return NextResponse.next()
  const entrada = request.nextUrl.pathname.startsWith("/mentor") ? "/entrar/mentor" : "/entrar"
  // A origem vem da configuração: atrás do proxy reverso, request.url chega sem a porta pública.
  return NextResponse.redirect(new URL(entrada, appUrl))
}

export const config = { matcher: ["/planos/:path*", "/documentos/:path*", "/jornada/:path*", "/equipe/:path*", "/administracao/:path*", "/mentor/:path*"] }
