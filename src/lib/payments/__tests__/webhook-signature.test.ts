import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildManifest, isValidMercadoPagoSignature } from "../webhook-signature";

const secret = "segredo";
const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");

describe("isValidMercadoPagoSignature", () => {
  const ts = "1742505638683";
  const manifest = buildManifest("123456", "req-1", ts);
  const header = `ts=${ts},v1=${sign(manifest)}`;

  it("monta o manifesto no formato do Mercado Pago", () => {
    expect(manifest).toBe("id:123456;request-id:req-1;ts:1742505638683;");
  });

  it("aceita assinatura válida", () => {
    expect(isValidMercadoPagoSignature({ xSignature: header, xRequestId: "req-1", dataId: "123456", secret })).toBe(true);
  });

  it("rejeita id adulterado, segredo errado ou cabeçalho ausente", () => {
    expect(isValidMercadoPagoSignature({ xSignature: header, xRequestId: "req-1", dataId: "999", secret })).toBe(false);
    expect(isValidMercadoPagoSignature({ xSignature: header, xRequestId: "req-1", dataId: "123456", secret: "x" })).toBe(false);
    expect(isValidMercadoPagoSignature({ xSignature: null, xRequestId: "req-1", dataId: "123456", secret })).toBe(false);
  });

  it("rejeita notificação antiga fora da tolerância", () => {
    const now = Number(ts) + 60 * 60 * 1000;
    expect(
      isValidMercadoPagoSignature({ xSignature: header, xRequestId: "req-1", dataId: "123456", secret, toleranceSeconds: 600, now }),
    ).toBe(false);
  });
});
