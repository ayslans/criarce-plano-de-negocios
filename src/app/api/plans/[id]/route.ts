import { connection } from "next/server"
import { repositorioPadrao } from "@/server/plan-repository"
import { comTratamentoDeBanco } from "@/server/respostas-api"

type Contexto = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Contexto) {
  await connection()
  const { id } = await params
  return comTratamentoDeBanco(async () => {
    const plano = await repositorioPadrao().obter(id)
    return plano ? Response.json(plano) : Response.json({ erro: "Plano não encontrado" }, { status: 404 })
  })
}
