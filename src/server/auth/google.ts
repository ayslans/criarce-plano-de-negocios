import { z } from "zod"
import type { ConfigAuth } from "./config"
import type { LoginGoogle } from "./usuarios"

const ESCOPO = "openid email profile"
const TEMPO_LIMITE_MS = 8000

export class CodigoInvalidoError extends Error {
  constructor() {
    super("O código de login do Google expirou ou já foi usado.")
    this.name = "CodigoInvalidoError"
  }
}

export class EmailNaoVerificadoError extends Error {
  constructor() {
    super("O Google não confirmou o e-mail desta conta.")
    this.name = "EmailNaoVerificadoError"
  }
}

// O motivo vai para o log: só recebe status, nome ou código de erro, nunca conteúdo da resposta.
export class GoogleIndisponivelError extends Error {
  constructor(motivo: string) {
    super(`Falha ao falar com o Google: ${motivo}`)
    this.name = "GoogleIndisponivelError"
  }
}

const tokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive(),
  scope: z.string().default(ESCOPO),
})

const perfilSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().min(1).max(255),
  name: z.string().max(255).nullish(),
  picture: z.string().nullish(),
})

const verificadoSchema = z.object({ email_verified: z.literal(true) })
const erroSchema = z.object({ error: z.enum(["invalid_grant", "invalid_client", "invalid_request", "redirect_uri_mismatch", "unauthorized_client"]) })

export function urlDeAutorizacao(config: ConfigAuth, state: string, challenge: string): string {
  const parametros = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: config.googleRedirectUri,
    response_type: "code",
    scope: ESCOPO,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    // Sem isto, quem sai volta direto para a mesma conta, sem poder trocar.
    prompt: "select_account",
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${parametros}`
}

// Corpo ilegível vira null: a mensagem do JSON.parse cita trechos do conteúdo, que pode ter tokens.
async function chamar(etapa: string, url: string, opcoes: RequestInit): Promise<{ resposta: Response; corpo: unknown }> {
  try {
    const resposta = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(TEMPO_LIMITE_MS) })
    return { resposta, corpo: await resposta.json().catch(() => null) }
  } catch (erro) {
    const { name, cause } = erro as Error & { cause?: { code?: unknown } }
    throw new GoogleIndisponivelError(`${etapa}, ${cause?.code ?? name}`)
  }
}

export async function trocarCodigo(config: ConfigAuth, code: string, verifier: string): Promise<LoginGoogle> {
  const troca = await chamar("token", "https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      redirect_uri: config.googleRedirectUri,
      code_verifier: verifier,
      grant_type: "authorization_code",
    }),
  })
  if (!troca.resposta.ok) {
    const erro = erroSchema.safeParse(troca.corpo).data?.error
    if (erro === "invalid_grant") throw new CodigoInvalidoError()
    throw new GoogleIndisponivelError(`token, status ${troca.resposta.status} ${erro ?? ""}`.trim())
  }
  const tokens = tokensSchema.safeParse(troca.corpo)
  if (!tokens.success) throw new GoogleIndisponivelError("token, formato inesperado")

  const consulta = await chamar("userinfo", "https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.data.access_token}` },
  })
  if (!consulta.resposta.ok) throw new GoogleIndisponivelError(`userinfo, status ${consulta.resposta.status}`)
  const perfil = perfilSchema.safeParse(consulta.corpo)
  if (!perfil.success) throw new GoogleIndisponivelError("userinfo, formato inesperado")
  if (!verificadoSchema.safeParse(consulta.corpo).success) throw new EmailNaoVerificadoError()

  return {
    sub: perfil.data.sub,
    email: perfil.data.email,
    nome: perfil.data.name ?? null,
    avatarUrl: perfil.data.picture ?? null,
    accessToken: tokens.data.access_token,
    refreshToken: tokens.data.refresh_token ?? null,
    expiraEm: new Date(Date.now() + tokens.data.expires_in * 1000),
    escopo: tokens.data.scope,
  }
}
