import { BancoIndisponivelError } from "@/server/plan-repository"

// Converte BancoIndisponivelError em 503; qualquer outro erro segue para o tratamento padrão do Next.
// A causa real (senha errada, banco inexistente, rede) vai para o log do servidor, nunca para a resposta.
export async function comTratamentoDeBanco(tarefa: () => Promise<Response>): Promise<Response> {
  try {
    return await tarefa()
  } catch (erro) {
    if (!(erro instanceof BancoIndisponivelError)) throw erro
    console.error("Banco de dados indisponível", erro.cause ?? erro)
    return Response.json({ erro: "Banco de dados indisponível. Tente novamente em instantes." }, { status: 503 })
  }
}
