import { DrizzleQueryError } from "drizzle-orm"
import { ZodError } from "zod"
import { ErroOperacional } from "@/server/erro-operacional"
import { FORMATO_CHAVE } from "@/server/idempotencia/executor"
import { BancoIndisponivelError, IdempotenciaError } from "@/server/plan-repository"
import { ChaveMestraError, ContaInativaError } from "@/server/seguranca/conta"

const falhaInesperada = () =>
  Response.json({ erro: "Não foi possível concluir a operação. Tente novamente em instantes." }, { status: 500 })

// Devolve a chave do cabeçalho, ou a resposta 400 pronta.
export function lerChaveIdempotencia(request: Request): string | Response {
  const chave = request.headers.get("idempotency-key") ?? ""
  if (FORMATO_CHAVE.test(chave)) return chave
  const erro = "Envie o cabeçalho Idempotency-Key com 16 a 128 caracteres: letras sem acento, números, dois-pontos, hífen ou sublinhado."
  return Response.json({ erro }, { status: 400 })
}

function raiz(erro: Error): Error & { code?: unknown } {
  let atual = erro
  for (let i = 0; i < 5 && atual.cause instanceof Error; i++) atual = atual.cause
  return atual
}

// Só `code` e `message` da causa raiz vão para o log: o erro inteiro carrega os parâmetros da consulta (JSON do plano).
export function causaRaiz(erro: Error): { code?: unknown; message: string } {
  const { code, message } = raiz(erro)
  return { code, message }
}

// Para erro inesperado: a mensagem do Drizzle traz os parâmetros da consulta, e a do Postgres pode citar o valor recebido.
// A do ErroOperacional é escrita para quem opera o app, sem dado algum.
export function semMensagem(erro: unknown): { code?: unknown; name: string; message?: string } {
  const causa = raiz(erro as Error)
  const { code, name, message } = causa
  return causa instanceof ErroOperacional ? { code, name, message } : { code, name }
}

// Converte em resposta os erros conhecidos do banco, da conta e da idempotência; os demais seguem para o Next, com a pilha.
// A causa real (senha errada, banco inexistente, rede) vai para o log do servidor, nunca para a resposta.
export async function comTratamentoDeBanco(tarefa: () => Promise<Response>): Promise<Response> {
  try {
    return await tarefa()
  } catch (erro) {
    // O log do Next levaria a mensagem do Drizzle, com o JSON do plano.
    if (erro instanceof DrizzleQueryError) {
      console.error("Erro inesperado na consulta ao banco", semMensagem(erro))
      return falhaInesperada()
    }
    // As rotas validam o corpo sem lançar: aqui o plano gravado é que não confere, e o erro cita as chaves de `avaliacoes`, que são texto livre.
    if (erro instanceof ZodError) {
      console.error("Plano gravado fora do formato", semMensagem(erro))
      return falhaInesperada()
    }
    if (erro instanceof IdempotenciaError) {
      const headers = erro.esperarS === undefined ? undefined : { "Retry-After": String(erro.esperarS) }
      return Response.json({ erro: erro.message }, { status: erro.status, headers })
    }
    if (erro instanceof ContaInativaError) return Response.json({ erro: "Esta conta não está ativa." }, { status: 403 })
    if (erro instanceof ChaveMestraError) {
      console.error("Chave mestra recusada", causaRaiz(erro))
      return falhaInesperada()
    }
    if (!(erro instanceof BancoIndisponivelError)) throw erro
    console.error("Banco de dados indisponível", causaRaiz(erro))
    return Response.json({ erro: "Banco de dados indisponível. Tente novamente em instantes." }, { status: 503 })
  }
}
