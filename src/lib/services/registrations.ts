import "server-only";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { categories, registrations, users, type RegistrationStatus } from "@/lib/db/schema";
import { createPreference, getPayment, type MercadoPagoPayment } from "@/lib/payments/mercadopago";
import { DomainError } from "./errors";

/* ─── Participante ─────────────────────────────────────────────── */

export async function listUserRegistrations(userId: string) {
  return db()
    .select({
      id: registrations.id,
      status: registrations.status,
      amountCents: registrations.amountCents,
      partnerName: registrations.partnerName,
      paidAt: registrations.paidAt,
      createdAt: registrations.createdAt,
      categoryName: categories.name,
      categorySlug: categories.slug,
      categoryDay: categories.day,
      categoryTime: categories.startTime,
    })
    .from(registrations)
    .innerJoin(categories, eq(categories.id, registrations.categoryId))
    .where(eq(registrations.userId, userId))
    .orderBy(desc(registrations.createdAt));
}

/** Cria (ou reaproveita) a inscrição pendente do atleta na categoria. */
export async function createRegistration(userId: string, categoryId: string, partnerName: string | null): Promise<string> {
  const [category] = await db().select().from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!category) throw new DomainError("Categoria não encontrada.");
  if (!category.registrationOpen || category.status !== "upcoming") throw new DomainError("As inscrições desta categoria estão encerradas.");
  if (category.priceCents <= 0) throw new DomainError("O valor da inscrição ainda não foi definido pela organização.");

  const [existing] = await db()
    .select()
    .from(registrations)
    .where(and(eq(registrations.userId, userId), eq(registrations.categoryId, categoryId)))
    .limit(1);

  if (existing?.status === "paid") throw new DomainError("Você já está inscrito e com pagamento confirmado nesta categoria.");
  if (existing) {
    await db()
      .update(registrations)
      .set({ status: "pending", partnerName: partnerName?.trim() || null, amountCents: category.priceCents })
      .where(eq(registrations.id, existing.id));
    return existing.id;
  }

  const [created] = await db()
    .insert(registrations)
    .values({ userId, categoryId, partnerName: partnerName?.trim() || null, amountCents: category.priceCents, status: "pending" })
    .returning({ id: registrations.id });
  return created.id;
}

/** Gera o link de pagamento do Mercado Pago para uma inscrição pendente do próprio usuário. */
export async function startCheckout(registrationId: string, userId: string): Promise<string> {
  const [row] = await db()
    .select({ reg: registrations, categoryName: categories.name, userName: users.name, userEmail: users.email })
    .from(registrations)
    .innerJoin(categories, eq(categories.id, registrations.categoryId))
    .innerJoin(users, eq(users.id, registrations.userId))
    .where(and(eq(registrations.id, registrationId), eq(registrations.userId, userId)))
    .limit(1);
  if (!row) throw new DomainError("Inscrição não encontrada.");
  if (row.reg.status !== "pending") throw new DomainError("Esta inscrição não está aguardando pagamento.");

  const preference = await createPreference({
    registrationId,
    title: `Inscrição Liga Caiçara — ${row.categoryName}`,
    description: `Inscrição individual na categoria ${row.categoryName}`,
    amountCents: row.reg.amountCents,
    payerEmail: row.userEmail,
    payerName: row.userName,
  });
  await db().update(registrations).set({ mpPreferenceId: preference.id }).where(eq(registrations.id, registrationId));
  return preference.initPoint;
}

export async function cancelOwnRegistration(registrationId: string, userId: string): Promise<void> {
  const result = await db()
    .update(registrations)
    .set({ status: "cancelled" })
    .where(and(eq(registrations.id, registrationId), eq(registrations.userId, userId), eq(registrations.status, "pending")))
    .returning({ id: registrations.id });
  if (result.length === 0) throw new DomainError("Só é possível cancelar inscrições pendentes.");
}

/* ─── Pagamentos (webhook e retorno) ───────────────────────────── */

const MP_TO_STATUS: Record<string, RegistrationStatus | null> = {
  approved: "paid",
  authorized: "pending",
  pending: "pending",
  in_process: "pending",
  in_mediation: "paid",
  rejected: "pending", // o atleta pode tentar pagar de novo
  cancelled: "pending",
  refunded: "cancelled",
  charged_back: "cancelled",
};

/**
 * Consulta o pagamento na API do Mercado Pago (fonte da verdade) e atualiza a inscrição.
 * Idempotente: pode ser chamado várias vezes para o mesmo pagamento.
 */
export async function syncPaymentFromMercadoPago(paymentId: string): Promise<{ registrationId: string; status: RegistrationStatus } | null> {
  const payment = await getPayment(paymentId);
  return applyPayment(payment);
}

export async function applyPayment(payment: MercadoPagoPayment): Promise<{ registrationId: string; status: RegistrationStatus } | null> {
  const registrationId = payment.externalReference;
  if (!registrationId || !/^[0-9a-f-]{36}$/i.test(registrationId)) return null;

  const [reg] = await db().select().from(registrations).where(eq(registrations.id, registrationId)).limit(1);
  if (!reg) return null;

  // Uma tentativa diferente (ex.: recusada) não desfaz uma inscrição já paga.
  if (reg.status === "paid" && reg.mpPaymentId && reg.mpPaymentId !== payment.id) {
    return { registrationId, status: reg.status };
  }

  let next = MP_TO_STATUS[payment.status] ?? reg.status;
  // Confere o valor pago contra o valor da inscrição.
  if (next === "paid" && Math.round(payment.transactionAmount * 100) < reg.amountCents) next = "pending";

  await db()
    .update(registrations)
    .set({
      status: next,
      mpPaymentId: payment.id,
      mpStatus: payment.status,
      paidManually: false,
      paidAt: next === "paid" ? reg.paidAt ?? (payment.dateApproved ? new Date(payment.dateApproved) : new Date()) : null,
    })
    .where(eq(registrations.id, registrationId));

  return { registrationId, status: next };
}

/* ─── Admin ────────────────────────────────────────────────────── */

export interface AdminRegistrationFilter {
  categoryId?: string;
  status?: RegistrationStatus;
}

export async function listRegistrationsForAdmin(filter: AdminRegistrationFilter) {
  const conditions: SQL[] = [];
  if (filter.categoryId) conditions.push(eq(registrations.categoryId, filter.categoryId));
  if (filter.status) conditions.push(eq(registrations.status, filter.status));

  return db()
    .select({
      id: registrations.id,
      status: registrations.status,
      amountCents: registrations.amountCents,
      partnerName: registrations.partnerName,
      mpPaymentId: registrations.mpPaymentId,
      mpStatus: registrations.mpStatus,
      paidAt: registrations.paidAt,
      paidManually: registrations.paidManually,
      createdAt: registrations.createdAt,
      userName: users.name,
      userEmail: users.email,
      userPhone: users.phone,
      categoryId: categories.id,
      categoryName: categories.name,
    })
    .from(registrations)
    .innerJoin(users, eq(users.id, registrations.userId))
    .innerJoin(categories, eq(categories.id, registrations.categoryId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(registrations.createdAt));
}

/** Baixa manual (ex.: pagamento em dinheiro/Pix direto). Fica marcado como manual. */
export async function setRegistrationStatusByAdmin(registrationId: string, status: RegistrationStatus): Promise<void> {
  const [reg] = await db().select().from(registrations).where(eq(registrations.id, registrationId)).limit(1);
  if (!reg || reg.status === status) return;
  await db()
    .update(registrations)
    .set({
      status,
      paidManually: status === "paid",
      paidAt: status === "paid" ? new Date() : null,
    })
    .where(eq(registrations.id, registrationId));
}
