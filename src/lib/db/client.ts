import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
/** Tipo aceito por funções que podem rodar dentro ou fora de uma transação. */
export type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { __lcDb?: Database };

/**
 * Pool pequeno: em ambiente serverless cada instância abre poucas conexões
 * e o pooler do Neon (PgBouncer) multiplexa o resto.
 */
function createDb(): Database {
  const url = env().DATABASE_URL;
  const pool = new Pool({
    connectionString: url,
    max: 3,
    idleTimeoutMillis: 10_000,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true },
  });
  // O Neon derruba conexões ociosas (scale-to-zero). Sem este handler, o erro
  // de uma conexão parada no pool vira uncaughtException e derruba a função.
  pool.on("error", (err) => console.error("[db] conexão ociosa encerrada:", err.message));
  return drizzle(pool, { schema });
}

export function db(): Database {
  globalForDb.__lcDb ??= createDb();
  return globalForDb.__lcDb;
}
