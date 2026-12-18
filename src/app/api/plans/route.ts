import { connection } from "next/server"
import { z } from "zod"
import { repositorioPadrao } from "@/server/plan-repository"

const corpoSchema = z.object({ nome: z.string().trim().min(1).max(120) })

export async function GET() {
  await connection()
  return Response.json(await repositorioPadrao().listar())
}

export async function POST(request: Request) {
  const corpo = corpoSchema.safeParse(await request.json().catch(() => null))
  if (!corpo.success) return Response.json({ issues: corpo.error.issues }, { status: 400 })
  return Response.json(await repositorioPadrao().criar(corpo.data.nome), { status: 201 })
}
