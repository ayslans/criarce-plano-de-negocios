// Linhas que o repositório em TypeScript grava, com os pedidos e as respostas, para o Python abrir, reconhecer e regravar.
// Ids, datas e cifra são aleatórios: rode uma vez, com `npx tsx scripts/gerar-gravacao.ts`, e versione.
import { writeFileSync } from "node:fs"
import { sql } from "drizzle-orm"
import type { SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import { criarDbComChave, CHAVES_TESTE, linhas, MESTRA_TESTE } from "@/server/db/teste"
import { criarRepositorioSql } from "@/server/plan-repository-sql"

const TABELAS = ["security.accounts", "entities.entity_registry", "entities.entity_versions", "idempotency.keys", "ledger.transactions"]
const SECOES: [SecaoSalvavel, unknown][] = [
  ["capa", { empresa: "  Sensora \ud800  ﬁrme ", cliente: "Ac\u0327a\u0303o\u00a0 🚀" }],
  ["financeiro", {
    dataInicio: "2026-01-05",
    regimeTributario: { tipo: "MEI", atividades: [{ atividade: "Comércio" }] },
    maoDeObra: { funcionarios: [{ quantidade: 2, salario: 1621.55 }], aliquotaEncargos: null },
    indicadores: { lucroDesejado: 1e20, tma: 0.1 + 0.2, diasUteis: 22 },
  }],
  ["avaliacoes", { 10: "Bom", 2: "Regular", "\uffff": "Bom", "😀": "Ótimo" }],
]

const db = await criarDbComChave()
const acesso = { usuarioId: "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11", sessaoHash: "5".repeat(64) }
const repo = criarRepositorioSql(db, CHAVES_TESTE, acesso)

const nome = "Ação  \ud800 🚀"
const criado = { nome, chave: "gravacao-typescript-0", resposta: await repo.criar(nome, "gravacao-typescript-0") }
const secoes = []
for (const [i, [secao, dados]] of SECOES.entries()) {
  const chave = `gravacao-typescript-${i + 1}`
  secoes.push({ secao, dados, chave, resposta: await repo.salvarSecao(criado.resposta.id, secao, dados, chave) })
}

const tabelas: Record<string, unknown[]> = {}
for (const tabela of TABELAS)
  tabelas[tabela] = (await linhas<{ linha: unknown }>(db, sql`select to_jsonb(t) as linha from ${sql.raw(tabela)} t`)).map((l) => l.linha)

const saida = { mestra: MESTRA_TESTE, acesso, criado, secoes, tabelas }
writeFileSync(new URL("../backend/tests/vetores/gravacao.json", import.meta.url), `${JSON.stringify(saida, null, 2)}\n`)