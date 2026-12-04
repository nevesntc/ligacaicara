import "server-only";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { categories, matches, pairs, registrations, tournaments, type Category, type Tournament } from "@/lib/db/schema";

/** Leitura do evento e das categorias (página inicial e listas). */
export async function getTournament(): Promise<Tournament | null> {
  const [row] = await db().select().from(tournaments).orderBy(asc(tournaments.startsOn)).limit(1);
  return row ?? null;
}

export async function listCategories(): Promise<Category[]> {
  return db().select().from(categories).orderBy(asc(categories.day), asc(categories.sortOrder), asc(categories.startTime));
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const [row] = await db().select().from(categories).where(eq(categories.slug, slug)).limit(1);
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

export async function listCategorySummaries(): Promise<CategorySummary[]> {
  const cats = await listCategories();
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
