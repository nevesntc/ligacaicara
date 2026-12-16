import "server-only";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { categories, groups, matches, pairs, registrations, users, type Category } from "@/lib/db/schema";
import { DomainError } from "./errors";

/**
 * Simulação interna do admin. Cada categoria real pode ter uma "sombra":
 * outra linha em `categories` (simulationOfId = categoria real) com duplas,
 * grupos e jogos próprios. Como tudo da competição é ligado pelo id da
 * categoria, o sorteio, os jogos e o mata-mata são exatamente os mesmos do
 * torneio oficial, mas nada da simulação aparece no site, nas inscrições
 * ou nos pagamentos (o catálogo ignora categorias com simulationOfId).
 */

export async function getSimulationOf(realCategoryId: string): Promise<Category | null> {
  const [row] = await db().select().from(categories).where(eq(categories.simulationOfId, realCategoryId)).limit(1);
  return row ?? null;
}

/** Abre (criando na primeira vez) a simulação de uma categoria real. */
export async function ensureSimulation(realCategoryId: string): Promise<string> {
  const existing = await getSimulationOf(realCategoryId);
  if (existing) return existing.id;
  const [real] = await db().select().from(categories).where(eq(categories.id, realCategoryId)).limit(1);
  if (!real) throw new DomainError("Categoria não encontrada.");
  if (real.simulationOfId) return real.id;
  const [created] = await db()
    .insert(categories)
    .values({
      tournamentId: real.tournamentId,
      name: real.name,
      slug: `simulacao-${real.id}`,
      day: real.day,
      startTime: real.startTime,
      status: "upcoming",
      priceCents: 0,
      pointsToWin: real.pointsToWin,
      maxPairs: null,
      registrationOpen: false,
      sortOrder: real.sortOrder,
      simulationOfId: real.id,
    })
    .onConflictDoNothing({ target: categories.simulationOfId })
    .returning({ id: categories.id });
  if (created) return created.id;
  // Outro clique criou ao mesmo tempo.
  return (await getSimulationOf(realCategoryId))!.id;
}

async function requireSimulation(simCategoryId: string): Promise<Category> {
  const [sim] = await db().select().from(categories).where(eq(categories.id, simCategoryId)).limit(1);
  if (!sim?.simulationOfId) throw new DomainError("Simulação não encontrada.");
  return sim;
}

/** Atletas já usados em duplas desta simulação. */
async function usersInSimulation(simCategoryId: string): Promise<Set<string>> {
  const rows = await db()
    .select({ a: pairs.player1UserId, b: pairs.player2UserId })
    .from(pairs)
    .where(eq(pairs.categoryId, simCategoryId));
  return new Set(rows.flatMap((r) => [r.a, r.b]).filter((id): id is string => !!id));
}

export interface SimCandidate {
  id: string;
  name: string;
  /** Situação da inscrição do atleta na categoria real (null = não inscrito). */
  status: "pending" | "paid" | "cancelled" | "refunded" | null;
}

/**
 * Qualquer atleta cadastrado (pago ou não, inscrito ou não) que ainda não
 * está numa dupla desta simulação. Organizadores (admins) não jogam.
 */
export async function listSimulationCandidates(simCategoryId: string): Promise<SimCandidate[]> {
  const sim = await requireSimulation(simCategoryId);
  const [rows, regs, used] = await Promise.all([
    db()
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(and(eq(users.role, "participant"), ne(users.passwordHash, "disabled")))
      .orderBy(asc(users.name)),
    db()
      .select({ userId: registrations.userId, status: registrations.status })
      .from(registrations)
      .where(eq(registrations.categoryId, sim.simulationOfId!)),
    usersInSimulation(simCategoryId),
  ]);
  const statusOf = new Map(regs.map((r) => [r.userId, r.status]));
  return rows.filter((u) => !used.has(u.id)).map((u) => ({ ...u, status: statusOf.get(u.id) ?? null }));
}

const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? full;

/** Dupla da simulação com dois atletas cadastrados quaisquer (sem precisar de inscrição). */
export async function createSimulationPair(simCategoryId: string, user1: string, user2: string, name: string | null): Promise<void> {
  await requireSimulation(simCategoryId);
  if (user1 === user2) throw new DomainError("Escolha dois atletas diferentes.");
  const found = await db()
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(inArray(users.id, [user1, user2]), eq(users.role, "participant"), ne(users.passwordHash, "disabled")));
  if (found.length !== 2) throw new DomainError("Atleta não encontrado.");
  const used = await usersInSimulation(simCategoryId);
  if (used.has(user1) || used.has(user2)) throw new DomainError("Um dos atletas já está em outra dupla desta simulação.");
  const nameOf = (id: string) => firstName(found.find((u) => u.id === id)!.name);
  await db()
    .insert(pairs)
    .values({ categoryId: simCategoryId, name: name?.trim() || `${nameOf(user1)} e ${nameOf(user2)}`, player1UserId: user1, player2UserId: user2 });
}

/**
 * Copia as duplas da categoria real para a simulação (os atletas são ligados
 * pelo cadastro, não pela inscrição). Quem já está na simulação é pulado.
 */
export async function copyRealPairsToSimulation(simCategoryId: string): Promise<string> {
  const sim = await requireSimulation(simCategoryId);
  const realPairs = await db().select().from(pairs).where(eq(pairs.categoryId, sim.simulationOfId!)).orderBy(asc(pairs.createdAt));
  const regIds = realPairs.flatMap((p) => [p.player1RegistrationId, p.player2RegistrationId]).filter((id): id is string => !!id);
  const regs = regIds.length
    ? await db().select({ id: registrations.id, userId: registrations.userId }).from(registrations).where(inArray(registrations.id, regIds))
    : [];
  const userOf = new Map(regs.map((r) => [r.id, r.userId]));
  const used = await usersInSimulation(simCategoryId);
  const existingNames = new Set(
    (await db().select({ name: pairs.name }).from(pairs).where(eq(pairs.categoryId, simCategoryId))).map((p) => p.name),
  );

  const rows: (typeof pairs.$inferInsert)[] = [];
  for (const p of realPairs) {
    const u1 = p.player1RegistrationId ? userOf.get(p.player1RegistrationId) ?? null : null;
    const u2 = p.player2RegistrationId ? userOf.get(p.player2RegistrationId) ?? null : null;
    if ((u1 && used.has(u1)) || (u2 && used.has(u2))) continue;
    if (!u1 && !u2 && existingNames.has(p.name)) continue;
    if (u1) used.add(u1);
    if (u2) used.add(u2);
    rows.push({ categoryId: simCategoryId, name: p.name, player1UserId: u1, player2UserId: u2 });
  }
  if (rows.length) await db().insert(pairs).values(rows);
  return rows.length ? `${rows.length} dupla(s) copiada(s) da categoria oficial.` : "Nenhuma dupla nova para copiar.";
}

/** Apaga tudo da simulação (duplas, grupos e jogos). A categoria real não é tocada. */
export async function resetSimulation(simCategoryId: string): Promise<void> {
  await requireSimulation(simCategoryId);
  await db().transaction(async (tx) => {
    await tx.delete(matches).where(eq(matches.categoryId, simCategoryId));
    await tx.delete(pairs).where(eq(pairs.categoryId, simCategoryId));
    await tx.delete(groups).where(eq(groups.categoryId, simCategoryId));
  });
}
