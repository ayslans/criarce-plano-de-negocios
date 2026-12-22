import { z } from "zod"
import { consumirCodigo } from "@/server/auth/codigos"
import { abrirSessao, emailSchema, rotaEmail } from "@/server/auth/rota-email"
import { gravarSenha, novaSenhaSchema } from "@/server/auth/senhas"
import { gravarLoginEmail } from "@/server/auth/usuarios"

const corpo = z.object({
  email: emailSchema,
  // Espaços são aceitos: o código colado pode vir com eles.
  codigo: z.string().transform((c) => c.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)),
  // Presente quando a pessoa está criando ou trocando a senha.
  senha: novaSenhaSchema.optional(),
})

const FORMATO = "Informe os 6 números do código e, se for criar uma senha, use de 8 a 128 caracteres."

export const POST = (request: Request) =>
  rotaEmail(request, corpo, FORMATO, async ({ dados: { email, codigo, senha }, db, config }) => {
    if (!(await consumirCodigo(db, email, codigo, config.segredoSessao)))
      return Response.json({ erro: "Código incorreto ou expirado. Confira os números ou peça um novo código." }, { status: 400 })

    const userId = await gravarLoginEmail(db, email)
    if (senha) await gravarSenha(db, userId, senha)
    return abrirSessao(db, userId, config.cookieSeguro)
  })