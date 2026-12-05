import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";

const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET ?? "test-secret";

test("webhook recusa assinatura inválida", async ({ request }) => {
  const res = await request.post("/api/webhooks/mercadopago?data.id=123&type=payment", {
    data: { type: "payment", data: { id: "123" } },
    headers: { "x-signature": "ts=1,v1=deadbeef", "x-request-id": "abc" },
  });
  expect(res.status()).toBe(401);
});

test("webhook aceita assinatura válida", async ({ request }) => {
  const ts = String(Math.floor(Date.now() / 1000));
  const v1 = createHmac("sha256", secret).update(`id:123;request-id:abc;ts:${ts};`).digest("hex");
  const res = await request.post("/api/webhooks/mercadopago?data.id=123&type=merchant_order", {
    data: { type: "merchant_order", data: { id: "123" } },
    headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": "abc" },
  });
  expect(res.status()).toBe(200);
});
