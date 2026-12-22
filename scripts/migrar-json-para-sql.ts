import { criarDb } from "../src/server/db/cliente"
import { descrever, donoPorEmail, idsDoDiretorio, migrarPlanos } from "../src/server/migrar-planos"
import { chavesDoApp, criarRepositorioArquivo } from "../src/server/plan-repository"
import { semearPortfolio } from "../src/server/portfolio"

const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL não definida. Informe a URL do PostgreSQL, por exemplo: DATABASE_URL=postgres://... npm run db:importar")
  process.exit(1)
}
const db = criarDb(url)

const dir = process.env.PLANS_DIR ?? "data/plans"
const ids = await idsDoDiretorio(dir).catch((erro: Error) => {
  console.error(`${erro.message}. Defina PLANS_DIR com a pasta dos planos .json (padrão: data/plans).`)
  return process.exit(1)
})

// Sem e-mail, os planos vão para a conta `sem-login`; e-mail vazio é erro, e não ausência.
const email = process.argv[2]

try {
  const chaves = chavesDoApp()
  const dono = email === undefined ? null : await donoPorEmail(db, email)
  if (email !== undefined && !dono) {
    console.error("Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes da importação.")
    process.exit(1)
  }
  const { inseridos, atualizados, ignorados, falhas } = await migrarPlanos(criarRepositorioArquivo(dir), db, ids, chaves, dono)
  console.log(`Migração a partir de ${dir}: ${inseridos} inseridos, ${atualizados} atualizados, ${ignorados} ignorados, ${falhas.length} com falha.`)
  for (const { id, erro } of falhas) console.error(`Falha no plano ${id}: ${erro}`)
  console.log(`Portfólio da tela de entrada: ${await semearPortfolio(db)} startups gravadas.`)
  process.exit(falhas.length > 0 ? 1 : 0)
} catch (erro) {
  console.error(`Importação interrompida: ${descrever(erro)}`)
  process.exit(1)
}
