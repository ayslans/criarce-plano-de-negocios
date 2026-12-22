import { DrizzleQueryError } from "drizzle-orm"
import { BancoIndisponivelError } from "@/server/plan-repository"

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
export function semMensagem(erro: unknown): { code?: unknown; name: string } {
  const { code, name } = raiz(erro as Error)
  return { code, name }
}

// Converte BancoIndisponivelError em 503 e falha de consulta em 500; os demais erros seguem para o Next, com a pilha.
// A causa real (senha errada, banco inexistente, rede) vai para o log do servidor, nunca para a resposta.
export async function comTratamentoDeBanco(tarefa: () => Promise<Response>): Promise<Response> {
  try {
    return await tarefa()
  } catch (erro) {
    // O log do Next levaria a mensagem do Drizzle, com o JSON do plano.
    if (erro instanceof DrizzleQueryError) {
      console.error("Erro inesperado na consulta ao banco", semMensagem(erro))
      return Response.json({ erro: "Não foi possível concluir a operação. Tente novamente em instantes." }, { status: 500 })
    }
    if (!(erro instanceof BancoIndisponivelError)) throw erro
    console.error("Banco de dados indisponível", causaRaiz(erro))
    return Response.json({ erro: "Banco de dados indisponível. Tente novamente em instantes." }, { status: 503 })
  }
}
