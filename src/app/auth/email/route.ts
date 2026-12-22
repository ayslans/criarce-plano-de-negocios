import { z } from "zod"
import { criarCodigo, descartarCodigo } from "@/server/auth/codigos"
import { enviarCodigo } from "@/server/auth/email"
import { emailSchema, rotaEmail } from "@/server/auth/rota-email"

const corpo = z.object({ email: emailSchema })

// shortcut: o limite é por e-mail; se robôs gastarem a cota do Resend, limitar também por IP no proxy reverso.
export const POST = (request: Request) =>
  rotaEmail(request, corpo, "Informe um e-mail válido.", async ({ dados: { email }, db, config }) => {
    const codigo = await criarCodigo(db, email, config.segredoSessao)
    if (!codigo)
      return Response.json({ erro: "Já enviamos um código há pouco. Aguarde alguns minutos antes de pedir outro." }, { status: 429 })
    if (await enviarCodigo(config, email, codigo)) return new Response(null, { status: 204 })

    await descartarCodigo(db, email, codigo, config.segredoSessao)
    // 500, e não 502: o Nginx contaria o 502 como falha da réplica e a tiraria do balanceamento.
    return Response.json({ erro: "Não foi possível enviar o código. Tente novamente em instantes." }, { status: 500 })
  })
