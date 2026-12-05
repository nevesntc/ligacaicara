import { afterAll, describe, expect, it } from "vitest";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "../schema";

/**
 * Teste de integração: confere que as migrações em drizzle/ criam todas as
 * tabelas e colunas declaradas em schema.ts (pega migração esquecida).
 * Roda só com TEST_DATABASE_URL definida (no CI é um Postgres descartável).
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("banco de dados (integração)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  afterAll(() => pool.end());

  const tables = (Object.values(schema) as unknown[])
    .filter((value): value is PgTable => is(value, PgTable))
    .map((table) => getTableConfig(table));

  it("encontra as tabelas no schema", () => {
    expect(tables.length).toBeGreaterThan(0);
  });

  it.each(tables.map((t) => [t.name, t] as const))("tabela %s existe com todas as colunas", async (name, table) => {
    const { rows } = await pool.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1",
      [name],
    );
    const existing = new Set(rows.map((r) => r.column_name));
    expect(existing.size, `tabela ${name} não existe — rode npm run db:generate`).toBeGreaterThan(0);
    const missing = table.columns.map((c) => c.name).filter((c) => !existing.has(c));
    expect(missing, `colunas faltando em ${name}`).toEqual([]);
  });
});
