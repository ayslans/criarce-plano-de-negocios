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
  // Sem a chave, a entrada por e-mail não é oferecida.
  resendApiKey: string | null
  resendFrom: string
}

const texto = z.string({ error: "ausente" })
const LOCAIS = ["localhost", "127.0.0.1", "[::1]"]

function urlPermitida(valor: string): boolean {
  if (!URL.canParse(valor)) return false
  const { protocol, hostname } = new URL(valor)
  return protocol === "https:" || (protocol === "http:" && LOCAIS.includes(hostname))
}

// `abort`: a comparação entre as duas URLs, no fim, só roda com ambas válidas.
const url = texto.refine(urlPermitida, { error: "precisa ser uma URL https (http só em localhost)", abort: true })
const urlDePostgres = (valor: string) => URL.canParse(valor) && ["postgres:", "postgresql:"].includes(new URL(valor).protocol)
const callbackDoApp = (appUrl: string) => new URL("/auth/google/callback", appUrl).href

// As mensagens do zod nunca incluem o valor recebido: segredo não chega ao log.
const esquema = z.object({
  GOOGLE_CLIENT_ID: texto,
  GOOGLE_CLIENT_SECRET: texto,
  GOOGLE_REDIRECT_URI: url,
  DATABASE_URL: texto.refine(urlDePostgres, "precisa ser uma URL postgres:// (caracteres especiais da senha codificados)"),
  TOKEN_ENCRYPTION_KEY: texto.regex(/^[0-9a-f]{64}$/i, "precisa ter 64 caracteres hexadecimais"),
  SESSION_SECRET: texto.min(32, "precisa ter ao menos 32 caracteres"),
  APP_FRONTEND_URL: url,
  RESEND_API_KEY: texto.optional(),
  RESEND_FROM: texto.default("CriarCE <onboarding@resend.dev>"),
}).refine((v) => new URL(v.GOOGLE_REDIRECT_URI).href === callbackDoApp(v.APP_FRONTEND_URL), {
  path: ["GOOGLE_REDIRECT_URI"],
  error: "precisa ser a origem de APP_FRONTEND_URL seguida de /auth/google/callback",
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
    resendApiKey: v.RESEND_API_KEY ?? null,
    resendFrom: v.RESEND_FROM,
  }
}
