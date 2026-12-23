import { createHmac, timingSafeEqual } from "node:crypto"

const NOMES = { sessao: "criarce_sessao", oauth: "criarce_oauth" } as const
export type Cookie = keyof typeof NOMES

export const VALIDADE_OAUTH_S = 600

type DadosOAuth = { state: string; verifier: string }

// Em https o prefixo `__Host-` faz o navegador recusar o cookie vindo de um subdomínio (atributo Domain)
// ou de outro path: ninguém além deste host consegue plantar uma sessão. Em http (só localhost) o prefixo
// exigiria Secure, então o nome fica sem ele.
export const nomeDoCookie = (cookie: Cookie, seguro: boolean) => (seguro ? `__Host-${NOMES[cookie]}` : NOMES[cookie])

export function lerCookie(request: Request, cookie: Cookie, seguro: boolean): string | null {
  const nome = nomeDoCookie(cookie, seguro)
  const pares = request.headers.get("cookie")?.split(";") ?? []
  // Só espaço e tab (RFC 6265): `trim()` tiraria também `\xa0`, e um cookie plantado com ele antes do nome
  // passa pelo navegador sem as regras do `__Host-`.
  const achados = pares.map((p) => p.replace(/^[ \t]+|[ \t]+$/g, "")).filter((p) => p.startsWith(`${nome}=`))
  // Dois cookies com o mesmo nome indicam que alguém plantou um deles: nenhum é aceito.
  return achados.length === 1 ? achados[0].slice(nome.length + 1) : null
}

// Path=/ é exigido pelo prefixo `__Host-`.
export function montarCookie(cookie: Cookie, valor: string, opcoes: { maxAge: number; seguro: boolean }): string {
  const { maxAge, seguro } = opcoes
  return `${nomeDoCookie(cookie, seguro)}=${valor}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${seguro ? "; Secure" : ""}`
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
