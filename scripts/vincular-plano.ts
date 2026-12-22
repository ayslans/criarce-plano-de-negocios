import { criarDb, encerrarDb } from "../src/server/db/cliente"
import { ErroOperacional } from "../src/server/erro-operacional"
import { descrever, vincularPlano } from "../src/server/migrar-planos"
import { chavesDoApp } from "../src/server/plan-repository"

// Sem repetir os argumentos: trocados de ordem, o id seria o e-mail.
const RECUSAS = {
  usuario_inexistente: "Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes do vínculo.",
  plano_inexistente: "Nenhum plano sem dono com esse id. Ele pode já ter sido vinculado.",
}

try {
  const [email, id] = process.argv.slice(2)
  if (!email || !id) throw new ErroOperacional("Uso: npm run db:vincular -- <e-mail> <id do plano>")
  const url = process.env.DATABASE_URL
  if (!url) throw new ErroOperacional("DATABASE_URL não definida. Exemplo: DATABASE_URL=postgres://... npm run db:vincular -- <e-mail> <id do plano>")
  const resultado = await vincularPlano(criarDb(url), chavesDoApp(), email, id)
  if (resultado !== "vinculado") throw new ErroOperacional(RECUSAS[resultado])
  console.log("Plano vinculado.")
} catch (erro) {
  console.error(`Vínculo não concluído: ${descrever(erro)}`)
  process.exitCode = 1
} finally {
  await encerrarDb()
}
