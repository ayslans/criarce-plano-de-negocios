import { z } from "zod"
import { abrirSessao, emailSchema, rotaEmail } from "@/server/auth/rota-email"
import { conferirSenha, senhaSchema } from "@/server/auth/senhas"

const corpo = z.object({ email: emailSchema, senha: senhaSchema })

// Uma resposta só para senha errada, conta inexistente, conta sem senha e excesso de tentativas: não revela quem tem conta.
const RECUSA = "E-mail ou senha incorretos. Depois de 10 tentativas, aguarde 15 minutos ou entre com um código."

export const POST = (request: Request) =>
  rotaEmail(request, corpo, "Informe um e-mail válido e a senha.", async ({ dados: { email, senha }, db, config }) => {
    const userId = await conferirSenha(db, email, senha)
    return userId ? abrirSessao(db, userId, config.cookieSeguro) : Response.json({ erro: RECUSA }, { status: 401 })
  })