import { criarDb } from "../src/server/db/cliente"
import { descrever, migrarLegados } from "../src/server/migrar-planos"
import { dirChaves } from "../src/server/seguranca/chaves"
import { prepararChaves, prepararLoginDoApp } from "../src/server/seguranca/preparar"

const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL não definida. Informe a URL do PostgreSQL, por exemplo: DATABASE_URL=postgres://... npm run db:migrar")
  process.exit(1)
}
const db = criarDb(url)

try {
  const dir = dirChaves()
  const chaves = await prepararChaves(db, dir)
  await prepararLoginDoApp(db, dir)
  const { inseridos, atualizados, ignorados, falhas } = await migrarLegados(db, chaves)
  console.log(`Chaves conferidas. Planos convertidos: ${inseridos} inseridos, ${atualizados} atualizados, ${ignorados} ignorados, ${falhas.length} com falha.`)
  for (const { id, erro } of falhas) console.error(`Falha no plano ${id}: ${erro}`)
  process.exit(falhas.length > 0 ? 1 : 0)
} catch (erro) {
  console.error(`Preparo interrompido: ${descrever(erro)}`)
  process.exit(1)
}
