import { connection } from "next/server"
import { comUsuario } from "@/server/auth/com-usuario"
import { repositorioPadrao } from "@/server/plan-repository"

type Contexto = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Contexto) {
  await connection()
  const { id } = await params
  return comUsuario(request, async (usuarioId) => {
    const plano = await repositorioPadrao(usuarioId).obter(id)
    return plano ? Response.json(plano) : Response.json({ erro: "Plano não encontrado" }, { status: 404 })
  })
}
