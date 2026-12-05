import { paymentEnv } from "@/lib/env";
import { isValidMercadoPagoSignature } from "@/lib/payments/webhook-signature";
import { syncPaymentFromMercadoPago } from "@/lib/services/registrations";

/**
 * Webhook do Mercado Pago (tópico "payment").
 * 1. Valida a assinatura `x-signature` com a assinatura secreta.
 * 2. Busca o pagamento na API (nunca confia no corpo da notificação).
 * 3. Atualiza a inscrição de forma idempotente.
 */
export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } };

  const dataId = url.searchParams.get("data.id") ?? (body.data?.id !== undefined ? String(body.data.id) : null);
  const type = url.searchParams.get("type") ?? body.type ?? url.searchParams.get("topic") ?? body.topic;

  const valid = isValidMercadoPagoSignature({
    xSignature: request.headers.get("x-signature"),
    xRequestId: request.headers.get("x-request-id"),
    dataId,
    secret: paymentEnv().MERCADOPAGO_WEBHOOK_SECRET,
  });
  if (!valid) {
    console.warn("[webhook-mp] assinatura inválida", { requestId: request.headers.get("x-request-id") });
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }

  // Outros tópicos (merchant_order etc.) são apenas confirmados.
  if (type !== "payment" || !dataId || !/^\d+$/.test(dataId)) {
    return Response.json({ received: true });
  }

  try {
    const result = await syncPaymentFromMercadoPago(dataId);
    return Response.json({ received: true, status: result?.status ?? "ignored" });
  } catch (error) {
    console.error("[webhook-mp] falha ao processar", error);
    // 500 faz o Mercado Pago tentar de novo mais tarde.
    return Response.json({ error: "processing failed" }, { status: 500 });
  }
}
