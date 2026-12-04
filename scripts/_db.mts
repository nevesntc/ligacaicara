import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/lib/db/schema";

/** Conexão para scripts de linha de comando (fora do Next.js). */
export function scriptDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL (ex.: no arquivo .env.local).");
  const pool = new Pool({ connectionString: url, max: 1 });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}
