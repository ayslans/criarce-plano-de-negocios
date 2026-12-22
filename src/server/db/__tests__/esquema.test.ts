// @vitest-environment node
import { sql } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import { schemasSalvaveis } from "@/features/plano/secoes-salvaveis"
import type { Db } from "../cliente"
import { criarDbTeste } from "../teste"

// PGlite devolve { rows }; postgres-js devolve o array direto.
const linhas = async <T>(db: Db, consulta: ReturnType<typeof sql>): Promise<T[]> => {
  const r: unknown = await db.execute(consulta)
  return Array.isArray(r) ? r : (r as { rows: T[] }).rows
}

const colunas = async (db: Db, tabela: string) => {
  const rows = await linhas<{ column_name: string; data_type: string; is_nullable: string }>(db,
    sql`select column_name, data_type, is_nullable from information_schema.columns
        where table_schema = 'public' and table_name = ${tabela} order by ordinal_position`,
  )
  return rows.map((c) => `${c.column_name}:${c.data_type}:${c.is_nullable}`)
}

describe("esquema do banco", () => {
  let db: Db
  beforeEach(async () => {
    db = await criarDbTeste()
  })

  it("cria as colunas de planos, plano_secoes e plano_avaliacoes", async () => {
    expect(await colunas(db, "planos")).toEqual([
      "id:text:NO",
      "nome:text:NO",
      "empresa:text:NO",
      "criado_em:timestamp with time zone:NO",
      "atualizado_em:timestamp with time zone:NO",
      "versao_schema:integer:NO",
      "usuario_id:uuid:YES",
    ])
    expect(await colunas(db, "plano_secoes")).toEqual([
      "plano_id:text:NO",
      "secao:text:NO",
      "dados:jsonb:NO",
      "atualizado_em:timestamp with time zone:NO",
    ])
    expect(await colunas(db, "plano_avaliacoes")).toEqual([
      "plano_id:text:NO",
      "bloco:text:NO",
      "nota:text:NO",
      "atualizado_em:timestamp with time zone:NO",
    ])
    expect(await colunas(db, "plano_alteracoes")).toEqual([
      "id:bigint:NO",
      "plano_id:text:NO",
      "secao:text:NO",
      "sessao_hash:text:NO",
      "criado_em:timestamp with time zone:NO",
    ])
  })

  it("cria as colunas de users, oauth_accounts e sessoes", async () => {
    expect(await colunas(db, "users")).toEqual([
      "id:uuid:NO",
      "email:character varying:NO",
      "email_verified:boolean:NO",
      "name:character varying:YES",
      "avatar_url:text:YES",
      "created_at:timestamp with time zone:NO",
      "updated_at:timestamp with time zone:NO",
    ])
    expect(await colunas(db, "oauth_accounts")).toEqual([
      "id:uuid:NO",
      "user_id:uuid:NO",
      "provider:character varying:NO",
      "provider_account_id:character varying:NO",
      "access_token_encrypted:text:YES",
      "refresh_token_encrypted:text:YES",
      "token_expires_at:timestamp with time zone:YES",
      "scope:text:YES",
      "created_at:timestamp with time zone:NO",
      "updated_at:timestamp with time zone:NO",
    ])
    expect(await colunas(db, "sessoes")).toEqual([
      "token_hash:text:NO",
      "user_id:uuid:NO",
      "expira_em:timestamp with time zone:NO",
      "criado_em:timestamp with time zone:NO",
      "encerrada_em:timestamp with time zone:YES",
    ])
  })

  it("não apaga usuário que ainda é dono de plano", async () => {
    await db.execute(sql`insert into users (id, email) values ('00000000-0000-4000-8000-000000000001', 'ana@exemplo.com')`)
    await db.execute(sql`insert into planos (id, nome, usuario_id) values ('p1', 'a', '00000000-0000-4000-8000-000000000001')`)
    await expect(db.execute(sql`delete from users`)).rejects.toThrow()
  })

  it("alteração exige seção conhecida e impede apagar a sessão que a fez", async () => {
    await db.execute(sql`insert into users (id, email) values ('00000000-0000-4000-8000-000000000001', 'ana@exemplo.com')`)
    await db.execute(sql`insert into sessoes (token_hash, user_id, expira_em) values ('h1', '00000000-0000-4000-8000-000000000001', now())`)
    await db.execute(sql`insert into planos (id, nome) values ('p1', 'a')`)
    const alterar = (secao: string) => db.execute(sql`insert into plano_alteracoes (plano_id, secao, sessao_hash) values ('p1', ${secao}, 'h1')`)
    await expect(alterar("outra")).rejects.toThrow()
    for (const secao of ["criacao", ...Object.keys(schemasSalvaveis)]) await alterar(secao)
    await expect(db.execute(sql`delete from sessoes`)).rejects.toThrow()
    await db.execute(sql`delete from planos`)
    await db.execute(sql`delete from sessoes`)
  })

  it("indexa as chaves estrangeiras usadas no login", async () => {
    const rows = await linhas<{ indexname: string }>(db, sql`select indexname from pg_indexes where schemaname = 'public'`)
    expect(rows.map((r) => r.indexname)).toEqual(
      expect.arrayContaining(["idx_oauth_accounts_user_id", "sessoes_user_id_idx", "planos_usuario_id_idx", "plano_alteracoes_plano_id_idx", "plano_alteracoes_sessao_hash_idx"]),
    )
  })

  it("rejeita id de plano fora do padrão", async () => {
    await expect(db.execute(sql`insert into planos (id, nome) values ('../x', 'a')`)).rejects.toThrow()
  })

  it("rejeita seção desconhecida e nota inválida", async () => {
    await db.execute(sql`insert into planos (id, nome) values ('p1', 'a')`)
    await expect(
      db.execute(sql`insert into plano_secoes (plano_id, secao, dados) values ('p1', 'outra', '{}')`),
    ).rejects.toThrow()
    await expect(
      db.execute(sql`insert into plano_avaliacoes (plano_id, bloco, nota) values ('p1', 'sumario', 'Péssimo')`),
    ).rejects.toThrow()
  })

  it("apagar o plano apaga seções e avaliações", async () => {
    await db.execute(sql`insert into planos (id, nome) values ('p1', 'a')`)
    await db.execute(sql`insert into plano_secoes (plano_id, secao, dados) values ('p1', 'capa', '{}')`)
    await db.execute(sql`insert into plano_avaliacoes (plano_id, bloco, nota) values ('p1', 'sumario', 'Bom')`)
    await db.execute(sql`delete from planos where id = 'p1'`)
    const rows = await linhas<{ n: number }>(db,
      sql`select (select count(*) from plano_secoes)::int + (select count(*) from plano_avaliacoes)::int as n`,
    )
    expect(rows[0].n).toBe(0)
  })
})

