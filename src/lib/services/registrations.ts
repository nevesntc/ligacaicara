import "server-only";
import { and, desc, eq, ilike, inArray, isNull, isNotNull, ne, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db/client";
import { categories, pairs, paymentEvents, registrations, tournaments, users, type RegistrationStatus } from "@/lib/db/schema";
import { photoUrl } from "@/lib/domain/image";
import { registrationStatusFor } from "@/lib/domain/payment-status";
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
    const [found] = await db()
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(and(eq(users.id, partner.userId), eq(users.role, "participant")))
      .limit(1);
    if (!found) throw new DomainError("Parceiro(a) não encontrado.");
    return { partnerUserId: found.id, partnerName: found.name };
  }
  return { partnerUserId: null, partnerName: partner.name?.trim() || null };
}

/** Cria (ou reaproveita) a inscrição pendente do atleta na categoria. */
export async function createRegistration(userId: string, categoryId: string, partner: PartnerChoice): Promise<string> {
  const [account] = await db().select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (account?.role === "admin") throw new DomainError("Contas de organizador não se inscrevem nos torneios. Use uma conta de atleta.");
  const [row] = await db()
    .select({ category: categories, archived: tournaments.archived })
    .from(categories)
    .innerJoin(tournaments, eq(tournaments.id, categories.tournamentId))
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!row || row.category.simulationOfId) throw new DomainError("Categoria não encontrada.");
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
    .select({ reg: registrations, categoryName: categories.name, eventName: tournaments.name, archived: tournaments.archived, userName: users.name, userEmail: users.email })
    .from(registrations)
    .innerJoin(categories, eq(categories.id, registrations.categoryId))
    .innerJoin(tournaments, eq(tournaments.id, categories.tournamentId))
    .innerJoin(users, eq(users.id, registrations.userId))
    .where(and(eq(registrations.id, registrationId), eq(registrations.userId, userId)))
    .limit(1);
  if (!row) throw new DomainError("Inscrição não encontrada.");
  if (row.reg.status !== "pending") throw new DomainError("Esta inscrição não está aguardando pagamento.");
  if (row.archived) throw new DomainError("Este evento não está mais recebendo inscrições.");

  // Um checkout por inscrição: o item leva o evento e a categoria, e o valor é o da categoria.
  const preference = await createPreference({
    registrationId,
    title: `${row.eventName} · ${row.categoryName}`,
    description: `Inscrição individual em ${row.categoryName} (${row.eventName})`,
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

export type PaymentSource = "webhook" | "retorno" | "admin";

/**
 * Consulta o pagamento na API do Mercado Pago (fonte da verdade) e atualiza a inscrição.
 * Idempotente: pode ser chamado várias vezes para o mesmo pagamento.
 */
export async function syncPaymentFromMercadoPago(
  paymentId: string,
  source: PaymentSource = "webhook",
): Promise<{ registrationId: string; status: RegistrationStatus } | null> {
  const payment = await getPayment(paymentId);
  return applyPayment(payment, source);
}

export async function applyPayment(
  payment: MercadoPagoPayment,
  source: PaymentSource = "webhook",
): Promise<{ registrationId: string; status: RegistrationStatus } | null> {
  const registrationId = payment.externalReference;
  if (!registrationId || !/^[0-9a-f-]{36}$/i.test(registrationId)) return null;

  const [reg] = await db().select().from(registrations).where(eq(registrations.id, registrationId)).limit(1);
  if (!reg) return null;

  const amountCents = Math.round(payment.transactionAmount * 100);
  const refundedCents = Math.round(payment.refundedAmount * 100);

  // Histórico: registra só quando algo muda (o webhook costuma repetir a mesma notificação).
  const [last] = await db()
    .select()
    .from(paymentEvents)
    .where(and(eq(paymentEvents.registrationId, registrationId), eq(paymentEvents.mpPaymentId, payment.id)))
    .orderBy(desc(paymentEvents.createdAt))
    .limit(1);
  const changed = !last || last.status !== payment.status || last.statusDetail !== payment.statusDetail || last.refundedCents !== refundedCents;
  if (changed) {
    await db().insert(paymentEvents).values({
      registrationId,
      mpPaymentId: payment.id,
      status: payment.status,
      statusDetail: payment.statusDetail,
      amountCents,
      refundedCents,
      source,
    });
  }

  // Uma tentativa diferente (ex.: recusada) não desfaz uma inscrição já paga por outro pagamento.
  if (reg.status === "paid" && reg.mpPaymentId && reg.mpPaymentId !== payment.id) {
    return { registrationId, status: reg.status };
  }

  const next = registrationStatusFor({ mpStatus: payment.status, paidCents: amountCents, expectedCents: reg.amountCents }, reg.status);

  await db()
    .update(registrations)
    .set({
      status: next,
      mpPaymentId: payment.id,
      mpStatus: payment.status,
      mpStatusDetail: payment.statusDetail,
      mpUpdatedAt: new Date(),
      paidManually: false,
      confirmedAt: next === "paid" ? reg.confirmedAt : null,
      paidAt: next === "paid" ? reg.paidAt ?? (payment.dateApproved ? new Date(payment.dateApproved) : new Date()) : next === "refunded" ? reg.paidAt : null,
    })
    .where(eq(registrations.id, registrationId));

  return { registrationId, status: next };
}

/** Histórico de pagamento de várias inscrições (painel), do mais novo para o mais antigo. */
export async function listPaymentEvents(registrationIds: string[]) {
  if (registrationIds.length === 0) return [];
  return db()
    .select()
    .from(paymentEvents)
    .where(inArray(paymentEvents.registrationId, registrationIds))
    .orderBy(desc(paymentEvents.createdAt));
}

/* ─── Admin ────────────────────────────────────────────────────── */

export interface AdminRegistrationFilter {
  categoryId?: string;
  tournamentId?: string;
  /** Só inscrições de eventos não arquivados. */
  activeEventsOnly?: boolean;
  /** "awaiting" = pago, mas ainda sem conferência do admin. */
  status?: RegistrationStatus | "awaiting";
}

export async function listRegistrationsForAdmin(filter: AdminRegistrationFilter) {
  const conditions: SQL[] = [];
  if (filter.categoryId) conditions.push(eq(registrations.categoryId, filter.categoryId));
  if (filter.activeEventsOnly) conditions.push(eq(tournaments.archived, false));
  if (filter.tournamentId) conditions.push(eq(categories.tournamentId, filter.tournamentId));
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
      mpStatusDetail: registrations.mpStatusDetail,
      mpUpdatedAt: registrations.mpUpdatedAt,
      paidAt: registrations.paidAt,
      paidManually: registrations.paidManually,
      confirmedAt: registrations.confirmedAt,
      partnerUserId: registrations.partnerUserId,
      partnerRegisteredName: partner.name,
      createdAt: registrations.createdAt,
      userId: users.id,
      userPhotoUpdatedAt: users.photoUpdatedAt,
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
 * Admin coloca um atleta cadastrado na categoria (torneio pago). Com `paid`,
 * a inscrição já entra como paga por fora (baixa manual); sem, fica pendente
 * e o atleta pode pagar pelo site. Pago é da inscrição, não do perfil.
 */
export async function enrollAthleteByAdmin(userId: string, categoryId: string, paid: boolean): Promise<string> {
  const [user] = await db()
    .select({ name: users.name, role: users.role, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.passwordHash === "disabled") throw new DomainError("Atleta não encontrado.");
  if (user.role === "admin") throw new DomainError("Contas de organizador não jogam os torneios.");
  const [category] = await db().select().from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!category || category.simulationOfId) throw new DomainError("Categoria não encontrada.");

  const status: RegistrationStatus = paid ? "paid" : "pending";
  const paidFields = paid ? { paidManually: true, paidAt: new Date() } : { paidManually: false, paidAt: null };
  const [existing] = await db()
    .select()
    .from(registrations)
    .where(and(eq(registrations.userId, userId), eq(registrations.categoryId, categoryId)))
    .limit(1);
  if (existing) {
    if (existing.status === "paid") return `${user.name} já está inscrito(a) e pago(a) nesta categoria.`;
    if (existing.status === status) return `${user.name} já está inscrito(a) nesta categoria, aguardando pagamento.`;
    await db().update(registrations).set({ status, ...paidFields, confirmedAt: null }).where(eq(registrations.id, existing.id));
  } else {
    await db().insert(registrations).values({ userId, categoryId, status, amountCents: category.priceCents, ...paidFields });
  }
  return paid ? `${user.name} inscrito(a) como pago(a) por fora.` : `${user.name} inscrito(a), aguardando pagamento.`;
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
