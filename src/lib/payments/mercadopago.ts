import "server-only";
import { paymentEnv } from "@/lib/env";

/**
 * Cliente mínimo da API REST do Mercado Pago (Checkout Pro via Preferências).
 * Sem SDK para manter o projeto leve; só usamos dois endpoints.
 */
const API = "https://api.mercadopago.com";

export interface PreferenceInput {
  registrationId: string;
  title: string;
  description: string;
  amountCents: number;
  payerEmail: string;
  payerName: string;
}

export interface Preference {
  id: string;
  initPoint: string;
}

export interface MercadoPagoPayment {
  id: string;
  status: string; // approved | pending | in_process | in_mediation | rejected | cancelled | refunded | charged_back
  statusDetail: string | null;
  externalReference: string | null;
  transactionAmount: number;
  refundedAmount: number;
  dateApproved: string | null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${paymentEnv().MERCADOPAGO_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Mercado Pago ${init.method ?? "GET"} ${path} falhou (${res.status}): ${body.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

export async function createPreference(input: PreferenceInput): Promise<Preference> {
  const base = paymentEnv().APP_URL;
  const isHttps = base.startsWith("https://");
  const [firstName, ...rest] = input.payerName.trim().split(/\s+/);

  const body = {
    items: [
      {
        id: input.registrationId,
        title: input.title,
        description: input.description,
        quantity: 1,
        currency_id: "BRL",
        unit_price: input.amountCents / 100,
      },
    ],
    payer: { email: input.payerEmail, name: firstName, surname: rest.join(" ") || undefined },
    external_reference: input.registrationId,
    statement_descriptor: "LIGA CAICARA",
    back_urls: {
      success: `${base}/inscricao/retorno`,
      pending: `${base}/inscricao/retorno`,
      failure: `${base}/inscricao/retorno`,
    },
    // O Mercado Pago só aceita auto_return e notification_url com URL pública (https).
    ...(isHttps ? { auto_return: "approved", notification_url: `${base}/api/webhooks/mercadopago` } : {}),
    expires: true,
    expiration_date_to: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
  };

  const data = await request<{ id: string; init_point: string }>("/checkout/preferences", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "X-Idempotency-Key": `${input.registrationId}-${Date.now()}` },
  });
  return { id: data.id, initPoint: data.init_point };
}

export async function getPayment(paymentId: string): Promise<MercadoPagoPayment> {
  if (!/^\d+$/.test(paymentId)) throw new Error("ID de pagamento inválido");
  const data = await request<{
    id: number;
    status: string;
    status_detail?: string | null;
    external_reference: string | null;
    transaction_amount: number;
    transaction_amount_refunded?: number | null;
    date_approved: string | null;
  }>(`/v1/payments/${paymentId}`);
  return {
    id: String(data.id),
    status: data.status,
    statusDetail: data.status_detail ?? null,
    externalReference: data.external_reference,
    transactionAmount: data.transaction_amount,
    refundedAmount: data.transaction_amount_refunded ?? 0,
    dateApproved: data.date_approved,
  };
}
