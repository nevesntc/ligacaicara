import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/lib/db/schema";

/**
 * Conexão para scripts de linha de comando (fora do Next.js).
 * `direct: true` usa a conexão direta do Neon (DATABASE_URL_UNPOOLED, sem o
 * pooler), recomendada para migrações. Sem ela, cai no DATABASE_URL.
 */
export function scriptDb({ direct = false }: { direct?: boolean } = {}) {
  const url = (direct && process.env.DATABASE_URL_UNPOOLED) || process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL (ex.: no arquivo .env.local).");
  const pool = new Pool({ connectionString: url, max: 1 });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}
