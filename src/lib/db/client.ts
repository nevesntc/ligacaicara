import "server-only";
import { cache } from "react";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
/** Tipo aceito por funções que podem rodar dentro ou fora de uma transação. */
export type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Um cliente por requisição. No Cloudflare Workers uma conexão TCP não pode
 * ser reaproveitada entre requisições, então nada de pool global: o `cache`
 * do React devolve o mesmo cliente dentro da mesma requisição e o pooler do
 * Neon (PgBouncer) multiplexa as conexões do lado do banco.
 */
export const db = cache((): Database => {
  const url = env().DATABASE_URL;
  const pool = new Pool({
    connectionString: url,
    max: 3,
    maxUses: 1,
    idleTimeoutMillis: 5_000,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true },
  });
  // Conexão derrubada pelo servidor (ex.: Neon suspendendo) não pode derrubar o
  // processo. "socket has been closed" é só o Workers avisando que fechou a
  // conexão já usada (maxUses: 1): é esperado e não vai para o log.
  pool.on("error", (error) => {
    if (/socket has been closed/i.test(error.message)) return;
    console.error("[db] erro em conexão ociosa", error.message);
  });
  return drizzle(pool, { schema });
});
