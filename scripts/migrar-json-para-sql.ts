import { criarDb } from "../src/server/db/cliente"
import { migrarPlanos } from "../src/server/migrar-planos"
import { criarRepositorioArquivo } from "../src/server/plan-repository"

const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL não definida. Informe a URL do PostgreSQL, por exemplo: DATABASE_URL=postgres://... npm run db:importar")
  process.exit(1)
}

const dir = process.env.PLANS_DIR ?? "data/plans"
const { inseridos, atualizados, ignorados } = await migrarPlanos(criarRepositorioArquivo(dir), criarDb(url))
console.log(`Migração concluída a partir de ${dir}: ${inseridos} inseridos, ${atualizados} atualizados, ${ignorados} ignorados.`)
process.exit(0)
