import "server-only";
import { and, asc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { categories, pairs, registrations, userPhotos, users, type User } from "@/lib/db/schema";
import { getDummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import { destroyAllSessions } from "@/lib/auth/session";
import { DomainError } from "./errors";

/** Versão do termo de privacidade aceito no cadastro (mude ao alterar a política). */
export const LGPD_CONSENT_VERSION = "2026-12-v1";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function registerParticipant(input: {
  name: string;
  email: string;
  phone: string | null;
  password: string;
}): Promise<User> {
  const email = normalizeEmail(input.email);
  const [existing] = await db().select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) throw new DomainError("Já existe uma conta com este e-mail.");

  const [user] = await db()
    .insert(users)
    .values({
      name: input.name.trim(),
      email,
      phone: input.phone?.trim() || null,
      passwordHash: await hashPassword(input.password),
      role: "participant",
      lgpdConsentAt: new Date(),
      lgpdConsentVersion: LGPD_CONSENT_VERSION,
    })
    .returning();
  return user;
}

/**
 * Cadastro feito pelo admin no painel (ex.: atleta que pagou por fora ou que vai
 * entrar numa simulação). É uma conta normal: a pessoa entra depois com o
 * e-mail e a senha definidos aqui. O consentimento fica marcado como "via admin".
 */
export async function createAthleteByAdmin(input: { name: string; email: string; phone: string | null; password: string }): Promise<User> {
  const email = normalizeEmail(input.email);
  const [existing] = await db().select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) throw new DomainError("Já existe uma conta com este e-mail.");
  const [user] = await db()
    .insert(users)
    .values({
      name: input.name.trim(),
      email,
      phone: input.phone?.trim() || null,
      passwordHash: await hashPassword(input.password),
      role: "participant",
      lgpdConsentAt: new Date(),
      lgpdConsentVersion: `${LGPD_CONSENT_VERSION}-via-admin`,
    })
    .returning();
  return user;
}

/** Atletas que podem entrar numa inscrição ou dupla (contas ativas, sem organizadores). */
export async function listActiveAthletes(): Promise<{ id: string; name: string; email: string }[]> {
  return db()
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(and(eq(users.role, "participant"), ne(users.passwordHash, "disabled")))
    .orderBy(asc(users.name));
}

/**
 * Confere e-mail e senha. Bloqueia a conta por alguns minutos após várias falhas.
 * A mensagem de erro é sempre a mesma para não revelar quais e-mails existem.
 */
export async function authenticate(emailInput: string, password: string): Promise<User> {
  const email = normalizeEmail(emailInput);
  const [user] = await db().select().from(users).where(eq(users.email, email)).limit(1);

  if (!user) {
    await verifyPassword(password, await getDummyHash());
    throw new DomainError("E-mail ou senha incorretos.");
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new DomainError("Muitas tentativas. Tente novamente em alguns minutos.");
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    const attempts = user.failedLoginAttempts + 1;
    const lock = attempts >= MAX_FAILED_ATTEMPTS;
    await db()
      .update(users)
      .set({
        failedLoginAttempts: lock ? 0 : attempts,
        lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      })
      .where(eq(users.id, user.id));
    throw new DomainError("E-mail ou senha incorretos.");
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await db().update(users).set({ failedLoginAttempts: 0, lockedUntil: null }).where(eq(users.id, user.id));
  }
  return user;
}

export async function getUser(userId: string): Promise<User | null> {
  const [user] = await db().select().from(users).where(eq(users.id, userId)).limit(1);
  return user ?? null;
}

export async function updateProfile(userId: string, data: { name: string; phone: string | null }): Promise<void> {
  await db().update(users).set({ name: data.name.trim(), phone: data.phone?.trim() || null }).where(eq(users.id, userId));
}

export async function changePassword(userId: string, current: string, next: string): Promise<void> {
  const user = await getUser(userId);
  if (!user || !(await verifyPassword(current, user.passwordHash))) throw new DomainError("Senha atual incorreta.");
  await db().update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, userId));
  await destroyAllSessions(userId);
}

/** LGPD: portabilidade — todos os dados pessoais do titular em JSON. */
export async function exportUserData(userId: string) {
  const user = await getUser(userId);
  if (!user) return null;
  const regs = await db()
    .select({
      categoria: categories.name,
      status: registrations.status,
      valorCentavos: registrations.amountCents,
      parceiro: registrations.partnerName,
      pagoEm: registrations.paidAt,
      criadoEm: registrations.createdAt,
    })
    .from(registrations)
    .innerJoin(categories, eq(categories.id, registrations.categoryId))
    .where(eq(registrations.userId, userId));
  return {
    titular: { nome: user.name, email: user.email, telefone: user.phone, temFoto: user.photoUpdatedAt !== null, criadoEm: user.createdAt },
    consentimento: { aceitoEm: user.lgpdConsentAt, versao: user.lgpdConsentVersion },
    inscricoes: regs,
  };
}

/**
 * LGPD: eliminação. Sem pagamentos confirmados, a conta é apagada.
 * Com pagamentos, os dados pessoais são anonimizados e o registro financeiro
 * é mantido (obrigação legal/contábil), sem vínculo identificável.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const user = await getUser(userId);
  if (!user) return;
  if (user.role === "admin") throw new DomainError("Contas de administrador não podem ser excluídas por aqui.");

  const paid = await db().select({ id: registrations.id, status: registrations.status }).from(registrations).where(eq(registrations.userId, userId));
  await destroyAllSessions(userId);

  if (!paid.some((r) => r.status === "paid")) {
    await db().delete(users).where(eq(users.id, userId));
    return;
  }
  await db().delete(userPhotos).where(eq(userPhotos.userId, userId));
  await db()
    .update(users)
    .set({
      name: "Titular removido",
      email: `removido+${userId}@anonimo.invalid`,
      phone: null,
      passwordHash: "disabled",
      photoUpdatedAt: null,
    })
    .where(eq(users.id, userId));
}

/* ─── Painel do admin ──────────────────────────────────────────── */

export interface AthleteRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  createdAt: Date;
  photoUpdatedAt: Date | null;
  registrationCount: number;
  paidCount: number;
}

/** Atletas cadastrados (sem admins e sem contas já removidas), com busca por nome ou e-mail. */
export async function listAthletesForAdmin(search: string, limit = 100): Promise<AthleteRow[]> {
  const term = search.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  const filters = [eq(users.role, "participant"), ne(users.passwordHash, "disabled")];
  if (term) filters.push(or(ilike(users.name, `%${term}%`), ilike(users.email, `%${term}%`))!);
  const rows = await db()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      createdAt: users.createdAt,
      photoUpdatedAt: users.photoUpdatedAt,
      registrationCount: sql<number>`count(${registrations.id})::int`,
      paidCount: sql<number>`count(${registrations.id}) filter (where ${registrations.status} = 'paid')::int`,
    })
    .from(users)
    .leftJoin(registrations, eq(registrations.userId, users.id))
    .where(and(...filters))
    .groupBy(users.id)
    .orderBy(asc(users.name))
    .limit(limit);
  return rows;
}

/**
 * Remoção de atleta pelo admin. Mesma regra da exclusão pelo próprio atleta:
 * sem pagamento, a conta e as inscrições somem; com pagamento, os dados
 * pessoais são apagados e o registro do pagamento fica anônimo. Em ambos os
 * casos o atleta sai das duplas e não consegue mais entrar.
 */
export async function removeAthleteByAdmin(userId: string): Promise<string> {
  const user = await getUser(userId);
  if (!user || user.passwordHash === "disabled") throw new DomainError("Atleta não encontrado.");
  if (user.role === "admin") throw new DomainError("Contas de administrador não podem ser removidas por aqui.");
  const regIds = (await db().select({ id: registrations.id }).from(registrations).where(eq(registrations.userId, userId))).map((r) => r.id);
  if (regIds.length > 0) {
    await db().update(pairs).set({ player1RegistrationId: null }).where(inArray(pairs.player1RegistrationId, regIds));
    await db().update(pairs).set({ player2RegistrationId: null }).where(inArray(pairs.player2RegistrationId, regIds));
    await db()
      .update(registrations)
      .set({ status: "cancelled", confirmedAt: null })
      .where(and(inArray(registrations.id, regIds), ne(registrations.status, "paid")));
  }
  await deleteAccount(userId);
  return `${user.name} foi removido(a).`;
}
