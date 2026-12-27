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

type Conta = { tipo: string; nome: string | null; ativo: boolean }
const respostaDeConta = (status: number, conta: Partial<Conta> = {}) => ({
  ok: status < 400,
  status,
  json: async () => ({ tipo: "startup", nome: null, ativo: true, ...conta }),
})

/** Resposta de `/api/conta`, que a guarda das áreas pede em toda tela. Sem ajuste, é uma startup ativa. */
export const pedidoDeConta = vi.fn(async () => respostaDeConta(200))
export const responderConta = (status: number, conta?: Partial<Conta>) => pedidoDeConta.mockImplementation(async () => respostaDeConta(status, conta))

type Documento = { tipo?: string; situacao?: string } & Record<string, unknown>
const semEnvio = { planoId: null, enviadoEm: null, prazo: null, mentor: null, representante: null, impedimento: "sem_equipe" }
const DOCUMENTOS: Documento[] = [
  { tipo: "plano", situacao: "em-preenchimento", ...semEnvio },
  { tipo: "requisitos", situacao: "nao-iniciado", ...semEnvio },
  { tipo: "levantamento", situacao: "nao-iniciado", ...semEnvio },
]
const respostaDeDocumentos = (mudancas: Documento[], avisoPorEmail: boolean, enviadaEm: string | null = null) => ({
  ok: true,
  status: 200,
  json: async () => ({ documentos: DOCUMENTOS.map((lido) => ({ ...lido, ...mudancas.find(({ tipo = "plano" }) => tipo === lido.tipo) })), avisoPorEmail, lista: { situacao: enviadaEm ? "recebida" : "aguardando", enviadaEm } }),
})

/** Resposta de `/api/documentos`, com os três documentos. Sem ajuste, nada foi enviado. */
export const pedidoDeDocumentos = vi.fn(async (): Promise<unknown> => respostaDeDocumentos([], false))
export const responderDocumentos = (...mudancas: Documento[]) => pedidoDeDocumentos.mockImplementation(async () => respostaDeDocumentos(mudancas, false))
/** O último envio da Lista de Compras. */
export const responderLista = (enviadaEm: string) => pedidoDeDocumentos.mockImplementation(async () => respostaDeDocumentos([], false, enviadaEm))
/** Muda um deles, por padrão o plano. */
export const responderDocumento = (documento: Documento = {}, avisoPorEmail = false) => pedidoDeDocumentos.mockImplementation(async () => respostaDeDocumentos([documento], avisoPorEmail))

/**
 * Separa `/auth/token`, `/api/conta` e `/api/documentos` do mock do teste, que segue contando só os outros pedidos.
 * Como em toda resposta de verdade, há cabeçalhos mesmo quando o teste não os informa.
 */
export const comToken = (outros: Fetch): Fetch => async (url, init) => {
  if (url === "/auth/token") return pedidoDeToken(init)
  if (url === "/api/conta") return pedidoDeConta()
  if (url === "/api/documentos") return pedidoDeDocumentos()
  const resposta = await outros(url, init)
  return resposta instanceof Response ? resposta : { headers: new Headers(), ...(resposta as object) }
}
