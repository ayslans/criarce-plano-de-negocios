import { z } from "zod"

export type ConfigWeb = { appUrl: string; apiUrl: string; cookieSeguro: boolean; loginAtivo: boolean }

const LOCAIS = ["localhost", "127.0.0.1", "[::1]"]
const lerUrl = (valor: string) => (URL.canParse(valor) ? new URL(valor) : null)

function urlDoApp(valor: string): boolean {
  const url = lerUrl(valor)
  return url?.protocol === "https:" || (url?.protocol === "http:" && LOCAIS.includes(url.hostname))
}

// Só a origem: os endereços da API são montados a partir da raiz.
function urlDaApi(valor: string): boolean {
  const url = lerUrl(valor)
  return url !== null && ["http:", "https:"].includes(url.protocol) && url.href === `${url.origin}/`
}

// As mensagens nunca incluem o valor recebido.
const texto = z.string({ error: "ausente" })
const esquema = z.object({
  APP_FRONTEND_URL: texto.refine(urlDoApp, "precisa ser uma URL https (http só em localhost)"),
  API_URL: texto.refine(urlDaApi, "precisa ser uma URL http ou https só com servidor e porta, sem caminho, consulta ou fragmento"),
})

export function lerConfigWeb(env: Record<string, string | undefined> = process.env): ConfigWeb {
  const producao = env.NODE_ENV === "production"
  const loginAtivo = env.AUTH_DESATIVADA !== "1"
  if (producao && !loginAtivo) throw new Error("AUTH_DESATIVADA=1 não é permitida em produção")

  // O compose repassa variáveis vazias: vazio conta como ausente.
  const lido = esquema.safeParse({
    APP_FRONTEND_URL: env.APP_FRONTEND_URL || (loginAtivo ? undefined : "http://localhost:3000"),
    API_URL: env.API_URL || (producao ? undefined : "http://127.0.0.1:8000"),
  })
  if (!lido.success) {
    const problemas = lido.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`)
    throw new Error(`Configuração da interface inválida:\n${problemas.join("\n")}`)
  }

  const { APP_FRONTEND_URL: appUrl, API_URL: apiUrl } = lido.data
  return { appUrl, apiUrl, cookieSeguro: new URL(appUrl).protocol === "https:", loginAtivo }
}

/** O mesmo nome usado pela API. Em https, `__Host-` impede que um subdomínio plante o cookie. */
export const nomeDoCookieDeSessao = (seguro: boolean) => (seguro ? "__Host-criarce_sessao" : "criarce_sessao")
