import "server-only";
import { z } from "zod";

/**
 * Variáveis de ambiente validadas em um único lugar.
 * Lidas sob demanda para que o build não exija segredos.
 */
const schema = z.object({
  DATABASE_URL: z.string().url(),
  APP_URL: z.string().url().transform((url) => url.replace(/\/$/, "")),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 30).default(8),
  MERCADOPAGO_ACCESS_TOKEN: z.string().min(1),
  MERCADOPAGO_WEBHOOK_SECRET: z.string().min(1),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${missing}`);
  }
  cached = parsed.data;
  return cached;
}
