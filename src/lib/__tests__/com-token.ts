import { vi } from "vitest"

const respostaDeToken = (status: number, valor = "token-1", conta?: string) => ({
  ok: status < 400,
  status,
  json: async () => ({ access_token: valor, token_type: "bearer", expires_in: 600, conta }),
})

/** Resposta de `/auth/token`. Com `expirarSessao`, o cookie deixa de valer. */
export const pedidoDeToken = vi.fn<(init?: RequestInit) => Promise<ReturnType<typeof respostaDeToken>>>(async () => respostaDeToken(200))
export const expirarSessao = () => pedidoDeToken.mockImplementation(async () => respostaDeToken(401))
/** Sem `conta`, a resposta é a de uma API anterior. */
export const responderToken = (status: number, valor?: string, conta?: string) =>
  pedidoDeToken.mockImplementation(async () => respostaDeToken(status, valor, conta))

/** Segura a próxima resposta de `/auth/token` até a função devolvida ser chamada. */
export function adiarToken(): () => void {
  let concluir = () => {}
  const espera = new Promise<void>((r) => (concluir = r))
  pedidoDeToken.mockImplementationOnce(async () => {
    await espera
    return respostaDeToken(200, "token-adiado")
  })
  return concluir
}

type Fetch = (url: string, init?: RequestInit) => unknown

/** Separa `/auth/token` do mock do teste, que segue contando só os outros pedidos. */
export const comToken = (outros: Fetch): Fetch => (url, init) => (url === "/auth/token" ? pedidoDeToken(init) : outros(url, init))
