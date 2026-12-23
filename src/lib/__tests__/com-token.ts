import { vi } from "vitest"

const respostaDeToken = (status: number, valor = "token-1") => ({
  ok: status < 400,
  status,
  json: async () => ({ access_token: valor, token_type: "bearer", expires_in: 600 }),
})

/** Resposta de `/auth/token`. Com `expirarSessao`, o cookie deixa de valer. */
export const pedidoDeToken = vi.fn(async () => respostaDeToken(200))
export const expirarSessao = () => pedidoDeToken.mockImplementation(async () => respostaDeToken(401))
export const responderToken = (status: number, valor?: string) => pedidoDeToken.mockImplementation(async () => respostaDeToken(status, valor))

type Fetch = (url: string, init?: RequestInit) => unknown

/** Separa `/auth/token` do mock do teste, que segue contando só os outros pedidos. */
export const comToken = (outros: Fetch): Fetch => (url, init) => (url === "/auth/token" ? pedidoDeToken() : outros(url, init))