import { criarDb, encerrarDb } from "../src/server/db/cliente"
import { ErroOperacional } from "../src/server/erro-operacional"
import { descrever, donoPorEmail, idsDoDiretorio, migrarPlanos } from "../src/server/migrar-planos"
import { chavesDoApp, criarRepositorioArquivo } from "../src/server/plan-repository"
import { semearPortfolio } from "../src/server/portfolio"

try {
  const url = process.env.DATABASE_URL
  if (!url) throw new ErroOperacional("DATABASE_URL não definida. Exemplo: DATABASE_URL=postgres://... npm run db:importar")
  const db = criarDb(url)
  const dir = process.env.PLANS_DIR ?? "data/plans"
  const ids = await idsDoDiretorio(dir)
  const chaves = chavesDoApp()
  // Sem e-mail, os planos vão para a conta `sem-login`; e-mail vazio é erro, e não ausência.
  const email = process.argv[2]
  const dono = email === undefined ? null : await donoPorEmail(db, email)
  if (email !== undefined && !dono)
    throw new ErroOperacional("Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes da importação.")
  const { inseridos, atualizados, ignorados, falhas } = await migrarPlanos(criarRepositorioArquivo(dir), db, ids, chaves, dono)
  console.log(`Migração a partir de ${dir}: ${inseridos} inseridos, ${atualizados} atualizados, ${ignorados} ignorados, ${falhas.length} com falha.`)
  for (const { id, erro } of falhas) console.error(`Falha no plano ${id}: ${erro}`)
  if (falhas.length) process.exitCode = 1
  console.log(`Portfólio da tela de entrada: ${await semearPortfolio(db)} startups gravadas.`)
} catch (erro) {
  console.error(`Importação interrompida: ${descrever(erro)}`)
  process.exitCode = 1
} finally {
  await encerrarDb()
}
