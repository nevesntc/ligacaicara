import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Valida o cabeçalho `x-signature` das notificações do Mercado Pago.
 * Manifesto: `id:{data.id};request-id:{x-request-id};ts:{ts};` assinado com HMAC-SHA256
 * usando a "assinatura secreta" do webhook. Pares ausentes são omitidos.
 */
export interface SignatureInput {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
  /** Janela aceita para o `ts`, em segundos (proteção contra replay). */
  toleranceSeconds?: number;
  now?: number;
}

export function parseSignatureHeader(header: string): { ts?: string; v1?: string } {
  const out: { ts?: string; v1?: string } = {};
  for (const part of header.split(",")) {
    const [rawKey, ...rest] = part.split("=");
    const key = rawKey?.trim().toLowerCase();
    const value = rest.join("=").trim();
    if (key === "ts" || key === "v1") out[key] = value;
  }
  return out;
}

export function buildManifest(dataId: string | null, requestId: string | null, ts: string): string {
  const parts: string[] = [];
  // O Mercado Pago orienta usar o id em minúsculas quando for alfanumérico.
  if (dataId) parts.push(`id:${dataId.toLowerCase()}`);
  if (requestId) parts.push(`request-id:${requestId}`);
  parts.push(`ts:${ts}`);
  return parts.join(";") + ";";
}

export function isValidMercadoPagoSignature(input: SignatureInput): boolean {
  if (!input.xSignature || !input.secret) return false;
  const { ts, v1 } = parseSignatureHeader(input.xSignature);
  if (!ts || !v1 || !/^\d+$/.test(ts) || !/^[0-9a-f]+$/i.test(v1)) return false;

  const expected = createHmac("sha256", input.secret)
    .update(buildManifest(input.dataId?.trim() || null, input.xRequestId?.trim() || null, ts))
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(v1.toLowerCase(), "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  if (input.toleranceSeconds !== undefined) {
    // O `ts` pode vir em segundos ou milissegundos.
    const tsMs = ts.length > 11 ? Number(ts) : Number(ts) * 1000;
    const drift = Math.abs((input.now ?? Date.now()) - tsMs) / 1000;
    if (drift > input.toleranceSeconds) return false;
  }
  return true;
}
