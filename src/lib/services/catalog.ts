import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { categories, matches, pairs, registrations, tournaments, type Category, type Tournament } from "@/lib/db/schema";

/**
 * Leitura de eventos e categorias (site público, inscrição e painel).
 * As simulações do admin (categorias com simulationOfId) ficam de fora de tudo aqui.
 */
const realOnly = isNull(categories.simulationOfId);

export async function listTournaments({ includeArchived = false } = {}): Promise<Tournament[]> {
  return db()
    .select()
    .from(tournaments)
    .where(includeArchived ? undefined : eq(tournaments.archived, false))
    .orderBy(desc(tournaments.startsOn));
}

/**
 * Evento em destaque na página inicial: o próximo (ou em andamento) que não
 * está arquivado; se todos já passaram, o mais recente.
 */
export async function getFeaturedTournament(today = new Date().toISOString().slice(0, 10)): Promise<Tournament | null> {
  const [upcoming] = await db()
    .select()
    .from(tournaments)
    .where(and(eq(tournaments.archived, false), gte(tournaments.endsOn, today)))
    .orderBy(asc(tournaments.startsOn))
    .limit(1);
  if (upcoming) return upcoming;
  const [latest] = await db().select().from(tournaments).where(eq(tournaments.archived, false)).orderBy(desc(tournaments.startsOn)).limit(1);
  return latest ?? null;
}

export async function getTournamentBySlug(slug: string): Promise<Tournament | null> {
  const [row] = await db().select().from(tournaments).where(eq(tournaments.slug, slug)).limit(1);
  return row ?? null;
}

export async function getTournamentById(id: string): Promise<Tournament | null> {
  const [row] = await db().select().from(tournaments).where(eq(tournaments.id, id)).limit(1);
  return row ?? null;
}

export async function listCategories(tournamentId?: string): Promise<Category[]> {
  return db()
    .select()
    .from(categories)
    .where(and(realOnly, tournamentId ? eq(categories.tournamentId, tournamentId) : undefined))
    .orderBy(asc(categories.day), asc(categories.sortOrder), asc(categories.startTime));
}

export interface CategoryWithEvent extends Category {
  tournamentName: string;
  tournamentSlug: string;
}

/** Categorias dos eventos ativos (não arquivados), com o nome do evento. */
export async function listActiveCategoriesWithEvent(): Promise<CategoryWithEvent[]> {
  const rows = await db()
    .select({ category: categories, tournamentName: tournaments.name, tournamentSlug: tournaments.slug })
    .from(categories)
    .innerJoin(tournaments, eq(tournaments.id, categories.tournamentId))
    .where(and(eq(tournaments.archived, false), realOnly))
    .orderBy(asc(tournaments.startsOn), asc(categories.day), asc(categories.sortOrder), asc(categories.startTime));
  return rows.map((r) => ({ ...r.category, tournamentName: r.tournamentName, tournamentSlug: r.tournamentSlug }));
}

/** Categoria pública pelo endereço. Simulações nunca são encontradas aqui. */
export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const [row] = await db().select().from(categories).where(and(eq(categories.slug, slug), realOnly)).limit(1);
  return row ?? null;
}

export async function getCategoryById(id: string): Promise<Category | null> {
  const [row] = await db().select().from(categories).where(eq(categories.id, id)).limit(1);
  return row ?? null;
}

export interface CategorySummary extends Category {
  pairCount: number;
  paidCount: number;
  championName: string | null;
}

export async function listCategorySummaries(tournamentId: string): Promise<CategorySummary[]> {
  return summarizeCategories(await listCategories(tournamentId));
}

/** Acrescenta contagens (duplas, pagos) e campeão a uma lista de categorias. */
export async function summarizeCategories<T extends Category>(cats: T[]): Promise<(T & CategorySummary)[]> {
  if (cats.length === 0) return [];
  const ids = cats.map((c) => c.id);

  const [pairCounts, paidCounts, finals] = await Promise.all([
    db().select({ categoryId: pairs.categoryId, n: count() }).from(pairs).where(inArray(pairs.categoryId, ids)).groupBy(pairs.categoryId),
    db()
      .select({ categoryId: registrations.categoryId, n: count() })
      .from(registrations)
      .where(and(inArray(registrations.categoryId, ids), eq(registrations.status, "paid")))
      .groupBy(registrations.categoryId),
    db()
      .select({ categoryId: matches.categoryId, name: pairs.name, status: matches.status })
      .from(matches)
      .innerJoin(pairs, eq(pairs.id, matches.winnerPairId))
      .where(and(inArray(matches.categoryId, ids), eq(matches.phase, "final"))),
  ]);

  const pairMap = new Map(pairCounts.map((r) => [r.categoryId, r.n]));
  const paidMap = new Map(paidCounts.map((r) => [r.categoryId, r.n]));
  const champMap = new Map(finals.filter((f) => f.status === "finished").map((f) => [f.categoryId, f.name]));

  return cats.map((c) => ({
    ...c,
    pairCount: pairMap.get(c.id) ?? 0,
    paidCount: paidMap.get(c.id) ?? 0,
    championName: champMap.get(c.id) ?? null,
  }));
}
