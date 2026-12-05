import "server-only";
import { z } from "zod";

/**
 * Variáveis de ambiente validadas em um único lugar e lidas sob demanda, para
 * que o build não exija segredos. Estão em dois grupos: o site (banco e sessão)
 * funciona sozinho; o pagamento só é exigido quando alguém vai pagar ou quando
 * chega um webhook. Assim o site fica no ar mesmo antes do Mercado Pago estar
 * configurado.
 */
const coreSchema = z.object({
  DATABASE_URL: z.string().url(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 30).default(8),
});

const paymentSchema = z.object({
  APP_URL: z.string().url().transform((url) => url.replace(/\/$/, "")),
  MERCADOPAGO_ACCESS_TOKEN: z.string().min(1),
  MERCADOPAGO_WEBHOOK_SECRET: z.string().min(1),
});

export type Env = z.infer<typeof coreSchema>;
export type PaymentEnv = z.infer<typeof paymentSchema>;

function parse<T>(schema: z.ZodType<T>): T {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${missing}`);
  }
  return parsed.data;
}

let core: Env | null = null;
let payment: PaymentEnv | null = null;

/** Banco e sessão: necessárias para qualquer página. */
export function env(): Env {
  core ??= parse(coreSchema);
  return core;
}

/** Mercado Pago e URL pública: necessárias só no pagamento e no webhook. */
export function paymentEnv(): PaymentEnv {
  payment ??= parse(paymentSchema);
  return payment;
}
