import { criarDb } from "../src/server/db/cliente"
import { descrever, vincularPlano } from "../src/server/migrar-planos"
import { chavesDoApp } from "../src/server/plan-repository"

const [email, id] = process.argv.slice(2)
if (!email || !id) {
  console.error("Uso: npm run db:vincular -- <e-mail> <id do plano>")
  process.exit(1)
}

const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL não definida. Informe a URL do PostgreSQL, por exemplo: DATABASE_URL=postgres://... npm run db:vincular -- <e-mail> <id do plano>")
  process.exit(1)
}
const db = criarDb(url)

// Sem repetir os argumentos: trocados de ordem, o id seria o e-mail.
const MENSAGENS = {
  vinculado: "Plano vinculado.",
  usuario_inexistente: "Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes do vínculo.",
  plano_inexistente: "Nenhum plano sem dono com esse id. Ele pode já ter sido vinculado.",
}

try {
  const resultado = await vincularPlano(db, chavesDoApp(), email, id)
  console[resultado === "vinculado" ? "log" : "error"](MENSAGENS[resultado])
  process.exit(resultado === "vinculado" ? 0 : 1)
} catch (erro) {
  console.error(`Vínculo interrompido: ${descrever(erro)}`)
  process.exit(1)
}
