export class SessaoExpiradaError extends Error {}

/** Recusa com texto pronto para a tela, como o campo `erro` das respostas da API. `motivo` distingue os conflitos, e `campo` é o que corrigir. */
export class RecusaError extends Error {
  constructor(
    mensagem: string,
    readonly motivo?: string,
    readonly campo?: string,
  ) {
    super(mensagem)
  }
}

/** A ação não aconteceu, mas nada deu errado: a tela mostra o texto como informação. */
export class AvisoError extends RecusaError {}

const MARGEM_MS = 60_000
const LIMITE_TOKEN_MS = 10_000
const SEM_LOGIN = { access_token: null, expires_in: 600 }

/** Só em memória, nunca no armazenamento do navegador. `valor` nulo: login desativado no servidor. */
let token: { valor: string | null; venceEm: number } | undefined
/** Conta do primeiro token. Só uma nova carga da página a troca. */
let conta: string | undefined
let renovacao: Promise<void> | undefined

// O relógio decide, e não um timer: timers param com o computador suspenso.
const tokenValido = () => token !== undefined && Date.now() < token.venceEm

async function pedirToken(): Promise<void> {
  const enviadoEm = Date.now()
  // Todos os pedidos esperam por este: sem limite, uma conexão pendurada prenderia as gravações.
  const resposta = await fetch("/auth/token", { method: "POST", signal: AbortSignal.timeout(LIMITE_TOKEN_MS) })
  if (resposta.status === 401) throw new SessaoExpiradaError("Sessão expirada")
  if (!resposta.ok) throw new Error(`Falha ${resposta.status} em /auth/token`)
  const lido: { access_token: string | null; expires_in: number; conta?: string } = resposta.status === 204 ? SEM_LOGIN : await resposta.json()
  // Outra pessoa entrou em outra aba: o que está nesta página não pode ser gravado na conta dela.
  if (conta && lido.conta && lido.conta !== conta) throw new SessaoExpiradaError("Sessão de outra conta")
  conta ??= lido.conta
  token = { valor: lido.access_token, venceEm: enviadoEm + lido.expires_in * 1000 }
}

/** Troca o cookie de sessão por um token novo. Chamadas simultâneas compartilham o mesmo pedido. */
export function renovarToken(): Promise<void> {
  renovacao ??= pedirToken().finally(() => (renovacao = undefined))
  return renovacao
}

// Cabeçalhos só como objeto simples: um `Headers` se perderia no espalhamento.
type Pedido = RequestInit & { headers?: Record<string, string> }

const enviar = (url: string, init?: Pedido) =>
  fetch(url, token?.valor ? { ...init, headers: { ...init?.headers, authorization: `Bearer ${token.valor}` } } : init)

/**
 * `fetch` com o token de acesso. Um 401 renova o token e repete o pedido uma vez, igual.
 * `conferir` roda depois de cada espera, antes do envio: se lançar, o pedido não sai.
 */
export async function fetchApi(url: string, init?: Pedido, conferir?: () => void): Promise<Response> {
  // Sem `await` quando o token vale: ao fechar a aba, o navegador só envia o que saiu de forma síncrona.
  if (!tokenValido()) {
    await renovarToken()
    conferir?.()
  }
  const usado = token
  const resposta = await enviar(url, init)
  if (resposta.status !== 401) return resposta

  // Outro pedido pode já ter renovado enquanto este estava em voo.
  if (token === usado || !tokenValido()) await renovarToken()
  conferir?.()
  const repetida = await enviar(url, init)
  if (repetida.status === 401) throw new SessaoExpiradaError("Sessão expirada")
  return repetida
}

/** Envia JSON. Sem corpo na resposta (204), devolve `undefined`. A recusa que traz texto da API vira `RecusaError`. */
export async function gravarApi<T>(method: "POST" | "PUT", url: string, dados?: unknown): Promise<T> {
  const resposta = await fetchApi(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(dados) })
  if (resposta.status === 204) return undefined as T
  if (resposta.ok) return resposta.json() as Promise<T>
  // O proxy pode responder com uma página HTML no lugar do JSON da API.
  const corpo = (await resposta.json().catch(() => null)) as { erro?: string; motivo?: string } | null
  throw corpo?.erro ? new RecusaError(corpo.erro, corpo.motivo) : new Error(`Falha ${resposta.status} em ${url}`)
}

export const postarApi = <T>(url: string, dados?: unknown) => gravarApi<T>("POST", url, dados)

/** Mantém o token válido enquanto um plano está aberto. Devolve a função que encerra. */
export function manterToken(): () => void {
  let ativo = true
  let timer: ReturnType<typeof setTimeout> | undefined

  const agendar = (esperaMinima: number) => {
    clearTimeout(timer)
    if (ativo) timer = setTimeout(renovar, Math.max(esperaMinima, (token?.venceEm ?? 0) - MARGEM_MS - Date.now()))
  }
  // A falha não aparece na tela: o token atual segue em uso, e o próximo pedido trata o erro.
  const renovar = () => void renovarToken().catch(() => undefined).then(() => agendar(MARGEM_MS))
  const aoVoltar = () => {
    if (document.visibilityState === "visible") renovar()
  }

  agendar(0)
  document.addEventListener("visibilitychange", aoVoltar)
  return () => {
    ativo = false
    clearTimeout(timer)
    document.removeEventListener("visibilitychange", aoVoltar)
  }
}
