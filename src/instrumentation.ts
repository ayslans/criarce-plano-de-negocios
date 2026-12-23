export async function register(): Promise<void> {
  // Bloco em vez de early return: só assim o bundler tira o process.exit do bundle Edge.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { lerConfigWeb } = await import("./lib/config-web")
    try {
      lerConfigWeb()
    } catch (erro) {
      console.error(erro instanceof Error ? erro.message : erro)
      process.exit(1)
    }
  }
}
