import { describe, expect, it } from "vitest";

/**
 * Integração real com o Mercado Pago usando credencial de TESTE.
 * Só roda quando MERCADOPAGO_TEST_ACCESS_TOKEN existe (secret do GitHub Actions); senão é pulado.
 */
const token = process.env.MERCADOPAGO_TEST_ACCESS_TOKEN;

describe.skipIf(!token)("Mercado Pago (sandbox)", () => {
  it("cria uma preferência de pagamento", async () => {
    Object.assign(process.env, {
      MERCADOPAGO_ACCESS_TOKEN: token,
      MERCADOPAGO_WEBHOOK_SECRET: process.env.MERCADOPAGO_WEBHOOK_SECRET ?? "sandbox",
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://x:x@localhost:5432/x",
      APP_URL: "https://ligacaicara.example.com",
    });
    const { createPreference } = await import("../mercadopago");
    const pref = await createPreference({
      registrationId: "00000000-0000-4000-8000-000000000000",
      title: "Teste automatizado",
      description: "CI",
      amountCents: 100,
      payerEmail: "test_user_ci@testuser.com",
      payerName: "Teste CI",
    });
    expect(pref.id).toBeTruthy();
    expect(pref.initPoint).toMatch(/^https:\/\/.*mercadopago/);
  }, 20_000);
});
