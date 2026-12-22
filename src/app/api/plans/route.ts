import { connection } from "next/server"
import { z } from "zod"
import { comUsuario } from "@/server/auth/com-usuario"
import { repositorioPadrao } from "@/server/plan-repository"
import { lerChaveIdempotencia } from "@/server/respostas-api"

const corpoSchema = z.object({ nome: z.string().trim().min(1).max(120) })

export async function GET(request: Request) {
  await connection()
  return comUsuario(request, async (acesso) => Response.json(await repositorioPadrao(acesso).listar()))
}

export async function POST(request: Request) {
  return comUsuario(request, async (acesso) => {
    const chave = lerChaveIdempotencia(request)
    if (chave instanceof Response) return chave
    const repo = repositorioPadrao(acesso)
    const corpo = corpoSchema.safeParse(await request.json().catch(() => null))
    if (!corpo.success) {
      await repo.recusar("plano.criar", "corpo_invalido", chave)
      return Response.json({ issues: corpo.error.issues }, { status: 400 })
    }
    return Response.json(await repo.criar(corpo.data.nome, chave), { status: 201 })
  })
}
