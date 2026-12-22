export async function register(): Promise<void> {
  // Bloco em vez de early return: só assim o bundler tira o process.exit do bundle Edge.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { lerConfigAuth } = await import("./server/auth/config")
    try {
      lerConfigAuth()
    } catch (erro) {
      console.error(erro instanceof Error ? erro.message : erro)
      process.exit(1)
    }
  }
}
