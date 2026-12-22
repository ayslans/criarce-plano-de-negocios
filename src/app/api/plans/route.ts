import { connection } from "next/server"
import { z } from "zod"
import { comUsuario } from "@/server/auth/com-usuario"
import { repositorioPadrao } from "@/server/plan-repository"

const corpoSchema = z.object({ nome: z.string().trim().min(1).max(120) })

export async function GET(request: Request) {
  await connection()
  return comUsuario(request, async (usuarioId) => Response.json(await repositorioPadrao(usuarioId).listar()))
}

export async function POST(request: Request) {
  return comUsuario(request, async (usuarioId) => {
    const corpo = corpoSchema.safeParse(await request.json().catch(() => null))
    if (!corpo.success) return Response.json({ issues: corpo.error.issues }, { status: 400 })
    return Response.json(await repositorioPadrao(usuarioId).criar(corpo.data.nome), { status: 201 })
  })
}
