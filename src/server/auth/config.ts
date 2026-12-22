import { z } from "zod"

export type ConfigAuth = {
  googleClientId: string
  googleClientSecret: string
  googleRedirectUri: string
  databaseUrl: string
  chaveTokens: Buffer
  segredoSessao: string
  appUrl: string
  cookieSeguro: boolean
}

const texto = z.string({ error: "ausente" })
const LOCAIS = ["localhost", "127.0.0.1", "[::1]"]

function urlDoAppPermitida(valor: string): boolean {
  if (!URL.canParse(valor)) return false
  const { protocol, hostname } = new URL(valor)
  return protocol === "https:" || (protocol === "http:" && LOCAIS.includes(hostname))
}

// As mensagens do zod nunca incluem o valor recebido: segredo não chega ao log.
const esquema = z.object({
  GOOGLE_CLIENT_ID: texto,
  GOOGLE_CLIENT_SECRET: texto,
  GOOGLE_REDIRECT_URI: texto.pipe(z.url({ error: "não é uma URL" })),
  DATABASE_URL: texto,
  TOKEN_ENCRYPTION_KEY: texto.regex(/^[0-9a-f]{64}$/i, "precisa ter 64 caracteres hexadecimais"),
  SESSION_SECRET: texto.min(32, "precisa ter ao menos 32 caracteres"),
  APP_FRONTEND_URL: texto.refine(urlDoAppPermitida, "precisa ser uma URL https (http só em localhost)"),
})

export function lerConfigAuth(env: Record<string, string | undefined> = process.env): ConfigAuth | null {
  if (env.AUTH_DESATIVADA === "1") {
    if (env.NODE_ENV === "production") throw new Error("AUTH_DESATIVADA=1 não é permitida em produção")
    return null
  }

  // O compose repassa variáveis vazias: vazio conta como ausente.
  const lido = esquema.safeParse(Object.fromEntries(Object.entries(env).filter(([, valor]) => valor)))
  if (!lido.success) {
    const problemas = lido.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`)
    throw new Error(`Configuração do login inválida:\n${problemas.join("\n")}`)
  }

  const v = lido.data
  return {
    googleClientId: v.GOOGLE_CLIENT_ID,
    googleClientSecret: v.GOOGLE_CLIENT_SECRET,
    googleRedirectUri: v.GOOGLE_REDIRECT_URI,
    databaseUrl: v.DATABASE_URL,
    chaveTokens: Buffer.from(v.TOKEN_ENCRYPTION_KEY, "hex"),
    segredoSessao: v.SESSION_SECRET,
    appUrl: v.APP_FRONTEND_URL,
    cookieSeguro: new URL(v.APP_FRONTEND_URL).protocol === "https:",
  }
}
