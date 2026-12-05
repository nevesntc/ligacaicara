import "server-only";
import { and, desc, eq, ilike, isNull, isNotNull, ne, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db/client";
import { categories, pairs, registrations, tournaments, users, type RegistrationStatus } from "@/lib/db/schema";
import { photoUrl } from "@/lib/domain/image";
import type { PlayerInfo } from "@/lib/domain/types";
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
      confirmedAt: registrations.confirmedAt,
      createdAt: registrations.createdAt,
      categoryId: categories.id,
      categoryStatus: categories.status,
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

/** Busca atletas cadastrados pelo nome, para indicar o parceiro(a). Retorna só nome e foto. */
export async function searchAthletes(query: string, excludeUserId: string, limit = 8): Promise<(PlayerInfo & { id: string })[]> {
  const term = query.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  if (term.length < 2) return [];
  const rows = await db()
    .select({ id: users.id, name: users.name, photoUpdatedAt: users.photoUpdatedAt })
    .from(users)
    .where(and(ilike(users.name, `%${term}%`), eq(users.role, "participant"), ne(users.id, excludeUserId), ne(users.passwordHash, "disabled")))
    .orderBy(users.name)
    .limit(limit);
  return rows.map((r) => ({ id: r.id, name: r.name, photoUrl: photoUrl(r.id, r.photoUpdatedAt) }));
}

export interface PartnerChoice {
  /** Atleta cadastrado escolhido na busca. */
  userId: string | null;
  /** Nome completo digitado (quando o parceiro ainda não tem cadastro). */
  name: string | null;
}

async function resolvePartner(userId: string, partner: PartnerChoice): Promise<{ partnerUserId: string | null; partnerName: string | null }> {
  if (partner.userId) {
    if (partner.userId === userId) throw new DomainError("Escolha outra pessoa como parceiro(a).");
    const [found] = await db().select({ id: users.id, name: users.name }).from(users).where(eq(users.id, partner.userId)).limit(1);
    if (!found) throw new DomainError("Parceiro(a) não encontrado.");
    return { partnerUserId: found.id, partnerName: found.name };
  }
  return { partnerUserId: null, partnerName: partner.name?.trim() || null };
}

/** Cria (ou reaproveita) a inscrição pendente do atleta na categoria. */
export async function createRegistration(userId: string, categoryId: string, partner: PartnerChoice): Promise<string> {
  const [row] = await db()
    .select({ category: categories, archived: tournaments.archived })
    .from(categories)
    .innerJoin(tournaments, eq(tournaments.id, categories.tournamentId))
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!row) throw new DomainError("Categoria não encontrada.");
  const { category } = row;
  if (row.archived || !category.registrationOpen || category.status !== "upcoming") throw new DomainError("As inscrições desta categoria estão encerradas.");
  if (category.priceCents <= 0) throw new DomainError("O valor da inscrição ainda não foi definido pela organização.");

  const [existing] = await db()
    .select()
    .from(registrations)
    .where(and(eq(registrations.userId, userId), eq(registrations.categoryId, categoryId)))
    .limit(1);

  if (existing?.status === "paid") throw new DomainError("Você já está inscrito e com pagamento confirmado nesta categoria.");
  const partnerFields = await resolvePartner(userId, partner);
  if (existing) {
    await db()
      .update(registrations)
      .set({ status: "pending", ...partnerFields, amountCents: category.priceCents, confirmedAt: null })
      .where(eq(registrations.id, existing.id));
    return existing.id;
  }

  const [created] = await db()
    .insert(registrations)
    .values({ userId, categoryId, ...partnerFields, amountCents: category.priceCents, status: "pending" })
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
      confirmedAt: next === "paid" ? reg.confirmedAt : null,
      paidAt: next === "paid" ? reg.paidAt ?? (payment.dateApproved ? new Date(payment.dateApproved) : new Date()) : null,
    })
    .where(eq(registrations.id, registrationId));

  return { registrationId, status: next };
}

/* ─── Admin ────────────────────────────────────────────────────── */

export interface AdminRegistrationFilter {
  categoryId?: string;
  /** Só inscrições de eventos não arquivados. */
  activeEventsOnly?: boolean;
  /** "awaiting" = pago, mas ainda sem conferência do admin. */
  status?: RegistrationStatus | "awaiting";
}

export async function listRegistrationsForAdmin(filter: AdminRegistrationFilter) {
  const conditions: SQL[] = [];
  if (filter.categoryId) conditions.push(eq(registrations.categoryId, filter.categoryId));
  if (filter.activeEventsOnly) conditions.push(eq(tournaments.archived, false));
  if (filter.status === "awaiting") conditions.push(eq(registrations.status, "paid"), isNull(registrations.confirmedAt));
  else if (filter.status) conditions.push(eq(registrations.status, filter.status));

  const partner = alias(users, "partner");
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
      confirmedAt: registrations.confirmedAt,
      partnerUserId: registrations.partnerUserId,
      partnerRegisteredName: partner.name,
      createdAt: registrations.createdAt,
      userName: users.name,
      userEmail: users.email,
      userPhone: users.phone,
      categoryId: categories.id,
      categoryName: categories.name,
      tournamentName: tournaments.name,
    })
    .from(registrations)
    .innerJoin(users, eq(users.id, registrations.userId))
    .innerJoin(categories, eq(categories.id, registrations.categoryId))
    .innerJoin(tournaments, eq(tournaments.id, categories.tournamentId))
    .leftJoin(partner, eq(partner.id, registrations.partnerUserId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(registrations.createdAt));
}

/**
 * Tira o atleta da dupla em que ele estiver (a dupla, os jogos e o nome dela
 * ficam; o admin escolhe o substituto na aba Duplas). Devolve o nome da dupla.
 */
async function unlinkFromPair(registrationId: string): Promise<string | null> {
  const [pair] = await db()
    .select({ id: pairs.id, name: pairs.name, p1: pairs.player1RegistrationId })
    .from(pairs)
    .where(or(eq(pairs.player1RegistrationId, registrationId), eq(pairs.player2RegistrationId, registrationId)))
    .limit(1);
  if (!pair) return null;
  await db()
    .update(pairs)
    .set(pair.p1 === registrationId ? { player1RegistrationId: null } : { player2RegistrationId: null })
    .where(eq(pairs.id, pair.id));
  return pair.name;
}

/**
 * Mudança de situação pelo admin: baixa manual (pagamento em dinheiro/Pix
 * direto, fica marcado como manual), cancelamento ou reabertura. Cancelar
 * também tira o atleta da dupla. Devolve uma mensagem para o painel.
 */
export async function setRegistrationStatusByAdmin(registrationId: string, status: RegistrationStatus): Promise<string | void> {
  const [reg] = await db().select().from(registrations).where(eq(registrations.id, registrationId)).limit(1);
  if (!reg || reg.status === status) return;
  await db()
    .update(registrations)
    .set({
      status,
      paidManually: status === "paid",
      paidAt: status === "paid" ? new Date() : null,
      confirmedAt: null,
    })
    .where(eq(registrations.id, registrationId));
  if (status !== "cancelled") return;
  const pairName = await unlinkFromPair(registrationId);
  return pairName ? `Inscrição cancelada e atleta retirado da dupla "${pairName}". Escolha o substituto na aba Duplas.` : "Inscrição cancelada.";
}

/**
 * Exclui a inscrição de vez. Inscrição paga precisa ser cancelada antes, para
 * o admin não apagar um pagamento sem querer (o estorno é feito no Mercado Pago).
 */
export async function deleteRegistrationByAdmin(registrationId: string): Promise<string> {
  const [reg] = await db().select({ status: registrations.status }).from(registrations).where(eq(registrations.id, registrationId)).limit(1);
  if (!reg) throw new DomainError("Inscrição não encontrada.");
  if (reg.status === "paid") throw new DomainError("Inscrição paga: cancele antes de excluir (o estorno, se houver, é feito no Mercado Pago).");
  const pairName = await unlinkFromPair(registrationId);
  await db().delete(registrations).where(eq(registrations.id, registrationId));
  return pairName ? `Inscrição excluída e atleta retirado da dupla "${pairName}".` : "Inscrição excluída.";
}

/** Conferência do admin: inscrição paga e ok para jogar (ou volta para "em confirmação"). */
export async function setRegistrationConfirmed(registrationId: string, confirmed: boolean): Promise<void> {
  const result = await db()
    .update(registrations)
    .set({ confirmedAt: confirmed ? new Date() : null })
    .where(and(eq(registrations.id, registrationId), eq(registrations.status, "paid"), confirmed ? isNull(registrations.confirmedAt) : isNotNull(registrations.confirmedAt)))
    .returning({ id: registrations.id });
  if (confirmed && result.length === 0) throw new DomainError("Só inscrições pagas podem ser confirmadas.");
}
