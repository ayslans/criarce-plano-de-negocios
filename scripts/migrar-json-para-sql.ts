import { criarDb } from "../src/server/db/cliente"
import { idsDoDiretorio, migrarPlanos } from "../src/server/migrar-planos"
import { chavesDoApp, criarRepositorioArquivo } from "../src/server/plan-repository"
import { semearPortfolio } from "../src/server/portfolio"

const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL não definida. Informe a URL do PostgreSQL, por exemplo: DATABASE_URL=postgres://... npm run db:importar")
  process.exit(1)
}

const dir = process.env.PLANS_DIR ?? "data/plans"
const ids = await idsDoDiretorio(dir).catch((erro: Error) => {
  console.error(`${erro.message}. Defina PLANS_DIR com a pasta dos planos .json (padrão: data/plans).`)
  return process.exit(1)
})
const { inseridos, atualizados, ignorados, falhas } = await migrarPlanos(criarRepositorioArquivo(dir), criarDb(url), ids, chavesDoApp())
console.log(`Migração a partir de ${dir}: ${inseridos} inseridos, ${atualizados} atualizados, ${ignorados} ignorados, ${falhas.length} com falha.`)
console.log(`Portfólio da tela de entrada: ${await semearPortfolio(criarDb(url))} startups gravadas.`)
for (const { id, erro } of falhas) console.error(`Falha no plano ${id}: ${erro}`)
process.exit(falhas.length > 0 ? 1 : 0)
