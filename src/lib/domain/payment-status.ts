import type { RegistrationStatus } from "@/lib/db/schema";

/**
 * Regras puras de pagamento do Mercado Pago: tradução dos status para o
 * português e qual situação a inscrição assume em cada um.
 * Status: https://www.mercadopago.com.br/developers/pt/reference/payments/_payments_id/get
 */

export const MP_STATUS_LABEL: Record<string, string> = {
  approved: "Aprovado",
  authorized: "Autorizado",
  pending: "Pendente",
  in_process: "Em análise",
  in_mediation: "Em disputa",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
  charged_back: "Estornado (chargeback)",
};

const MP_DETAIL_LABEL: Record<string, string> = {
  accredited: "Pagamento creditado",
  partially_refunded: "Reembolso parcial",
  pending_waiting_payment: "Aguardando o pagamento (Pix ou boleto)",
  pending_waiting_transfer: "Aguardando a transferência",
  pending_contingency: "Em processamento",
  pending_review_manual: "Em análise pelo Mercado Pago",
  pending_challenge: "Aguardando confirmação do comprador",
  cc_rejected_insufficient_amount: "Recusado: saldo ou limite insuficiente",
  cc_rejected_bad_filled_security_code: "Recusado: código de segurança inválido",
  cc_rejected_bad_filled_date: "Recusado: validade do cartão inválida",
  cc_rejected_bad_filled_other: "Recusado: dados do cartão incorretos",
  cc_rejected_call_for_authorize: "Recusado: o comprador precisa autorizar com o banco",
  cc_rejected_card_disabled: "Recusado: cartão desativado",
  cc_rejected_duplicated_payment: "Recusado: pagamento duplicado",
  cc_rejected_high_risk: "Recusado por segurança",
  cc_rejected_max_attempts: "Recusado: tentativas demais",
  cc_rejected_other_reason: "Recusado pelo banco",
  expired: "Expirou sem pagamento",
  by_payer: "Cancelado pelo comprador",
  by_collector: "Cancelado pelo vendedor",
  by_admin: "Cancelado pelo Mercado Pago",
  refunded: "Devolvido ao comprador",
  settled: "Disputa encerrada",
  in_process: "Disputa em andamento",
  reimbursed: "Valor devolvido",
};

export function mpStatusLabel(status: string | null | undefined): string | null {
  if (!status) return null;
  return MP_STATUS_LABEL[status] ?? status;
}

export function mpDetailLabel(detail: string | null | undefined): string | null {
  if (!detail) return null;
  return MP_DETAIL_LABEL[detail] ?? detail.replace(/_/g, " ");
}

/** Status do Mercado Pago que pedem atenção do organizador. */
export function mpNeedsAttention(status: string | null | undefined): boolean {
  return status === "in_mediation" || status === "charged_back" || status === "refunded";
}

export interface PaymentFacts {
  /** Status do pagamento no Mercado Pago. */
  mpStatus: string;
  /** Valor pago, em centavos. */
  paidCents: number;
  /** Valor da inscrição, em centavos. */
  expectedCents: number;
}

/**
 * Situação da inscrição a partir do pagamento.
 * - aprovado (ou em disputa, ainda com o dinheiro): pago, se o valor bate;
 * - reembolsado ou estornado: refunded;
 * - pendente, em análise, recusado ou cancelado: continua aguardando (pode tentar de novo).
 * Status desconhecido mantém a situação atual.
 */
export function registrationStatusFor(facts: PaymentFacts, current: RegistrationStatus): RegistrationStatus {
  switch (facts.mpStatus) {
    case "approved":
    case "in_mediation":
      return facts.paidCents >= facts.expectedCents ? "paid" : "pending";
    case "refunded":
    case "charged_back":
      return "refunded";
    case "authorized":
    case "pending":
    case "in_process":
    case "rejected":
    case "cancelled":
      return "pending";
    default:
      return current;
  }
}
