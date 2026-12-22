import { z } from "zod"
import { consumirCodigo } from "@/server/auth/codigos"
import { montarCookie } from "@/server/auth/cookies"
import { emailSchema, rotaEmail } from "@/server/auth/rota-email"
import { criarSessao, VALIDADE_SESSAO_S } from "@/server/auth/sessoes"
import { gravarLoginEmail } from "@/server/auth/usuarios"

// Espaços são aceitos: o código colado pode vir com eles.
const corpo = z.object({ email: emailSchema, codigo: z.string().transform((c) => c.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)) })

export const POST = (request: Request) =>
  rotaEmail(request, corpo, "Informe os 6 números do código.", async ({ dados: { email, codigo }, db, config }) => {
    if (!(await consumirCodigo(db, email, codigo, config.segredoSessao)))
      return Response.json({ erro: "Código incorreto ou expirado. Confira os números ou peça um novo código." }, { status: 400 })

    const token = await criarSessao(db, await gravarLoginEmail(db, email))
    const cookie = montarCookie("sessao", token, { maxAge: VALIDADE_SESSAO_S, seguro: config.cookieSeguro })
    return new Response(null, { status: 204, headers: { "Set-Cookie": cookie } })
  })
