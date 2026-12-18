import { BancoIndisponivelError } from "@/server/plan-repository"

// Só `code` e `message` da causa raiz vão para o log: o erro inteiro carrega os parâmetros da consulta (JSON do plano).
export function causaRaiz(erro: Error): { code?: unknown; message: string } {
  let atual: Error = erro
  for (let i = 0; i < 5 && atual.cause instanceof Error; i++) atual = atual.cause
  return { code: (atual as Error & { code?: unknown }).code, message: atual.message }
}

// Converte BancoIndisponivelError em 503; qualquer outro erro segue para o tratamento padrão do Next.
// A causa real (senha errada, banco inexistente, rede) vai para o log do servidor, nunca para a resposta.
export async function comTratamentoDeBanco(tarefa: () => Promise<Response>): Promise<Response> {
  try {
    return await tarefa()
  } catch (erro) {
    if (!(erro instanceof BancoIndisponivelError)) throw erro
    console.error("Banco de dados indisponível", causaRaiz(erro))
    return Response.json({ erro: "Banco de dados indisponível. Tente novamente em instantes." }, { status: 503 })
  }
}
