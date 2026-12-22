/** Erro com mensagem escrita para quem opera o app: sem segredo, e-mail, conteúdo nem valores de consulta. */
export class ErroOperacional extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = "ErroOperacional"
  }
}
