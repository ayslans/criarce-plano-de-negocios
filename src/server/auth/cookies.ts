import { createHmac, timingSafeEqual } from "node:crypto"

export const COOKIE_SESSAO = "criarce_sessao"
export const COOKIE_OAUTH = "criarce_oauth"

export const VALIDADE_OAUTH_S = 600

type DadosOAuth = { state: string; verifier: string }

export function lerCookie(request: Request, nome: string): string | null {
  const pares = request.headers.get("cookie")?.split(";") ?? []
  const par = pares.map((p) => p.trim()).find((p) => p.startsWith(`${nome}=`))
  return par ? par.slice(nome.length + 1) : null
}

export function montarCookie(nome: string, valor: string, opcoes: { maxAge: number; path: string; seguro: boolean }): string {
  const { maxAge, path, seguro } = opcoes
  return `${nome}=${valor}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${seguro ? "; Secure" : ""}`
}

const hmac = (conteudo: string, segredo: string) => createHmac("sha256", segredo).update(conteudo).digest("base64url")

export function assinar({ state, verifier }: DadosOAuth, segredo: string, agora = Date.now()): string {
  const conteudo = Buffer.from(JSON.stringify({ state, verifier, expira: agora + VALIDADE_OAUTH_S * 1000 })).toString("base64url")
  return `${conteudo}.${hmac(conteudo, segredo)}`
}

export function abrir(valor: string | null, segredo: string, agora = Date.now()): DadosOAuth | null {
  const [conteudo, assinatura, ...resto] = valor?.split(".") ?? []
  if (!conteudo || !assinatura || resto.length) return null

  const recebida = Buffer.from(assinatura)
  const esperada = Buffer.from(hmac(conteudo, segredo))
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) return null

  // Só chega aqui conteúdo que este servidor assinou.
  const { state, verifier, expira } = JSON.parse(Buffer.from(conteudo, "base64url").toString("utf8"))
  return agora < expira ? { state, verifier } : null
}
