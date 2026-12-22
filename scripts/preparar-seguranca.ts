import { criarDb, encerrarDb } from "../src/server/db/cliente"
import { ErroOperacional } from "../src/server/erro-operacional"
import { descrever, migrarLegados } from "../src/server/migrar-planos"
import { dirChaves } from "../src/server/seguranca/chaves"
import { prepararChaves, prepararLoginDoApp } from "../src/server/seguranca/preparar"

try {
  const url = process.env.DATABASE_URL
  if (!url) throw new ErroOperacional("DATABASE_URL não definida. Exemplo: DATABASE_URL=postgres://... npm run db:migrar")
  const db = criarDb(url)
  const dir = dirChaves()
  const chaves = await prepararChaves(db, dir)
  await prepararLoginDoApp(db, dir)
  const { inseridos, atualizados, ignorados, falhas } = await migrarLegados(db, chaves)
  console.log(`Chaves conferidas. Planos convertidos: ${inseridos} inseridos, ${atualizados} atualizados, ${ignorados} ignorados, ${falhas.length} com falha.`)
  for (const { id, erro } of falhas) console.error(`Falha no plano ${id}: ${erro}`)
  // Sem código 1: um plano com defeito não pode impedir o app inteiro de iniciar.
  if (falhas.length) console.error("Os planos com falha continuam intactos na tabela antiga. Depois de corrigir a causa, npm run db:migrar tenta de novo.")
} catch (erro) {
  console.error(`Preparo interrompido: ${descrever(erro)}`)
  process.exitCode = 1
} finally {
  await encerrarDb()
}
