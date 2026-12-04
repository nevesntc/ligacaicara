import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { categories, tournaments, type CategoryStatus } from "@/lib/db/schema";
import { DomainError } from "./errors";
import { slugify } from "./slug";

/** Escrita de evento e categorias (somente painel do admin). */
export async function updateTournament(
  id: string,
  data: { name: string; location: string; city: string; startsOn: string; endsOn: string; description: string | null },
): Promise<void> {
  await db().update(tournaments).set(data).where(eq(tournaments.id, id));
}

export interface CategoryInput {
  tournamentId: string;
  name: string;
  day: string;
  startTime: string;
  status: CategoryStatus;
  priceCents: number;
  pointsToWin: number;
  maxPairs: number | null;
  registrationOpen: boolean;
  sortOrder: number;
}

export async function createCategory(input: CategoryInput): Promise<void> {
  const slug = slugify(input.name);
  const [taken] = await db().select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
  if (taken) throw new DomainError("Já existe uma categoria com esse nome.");
  await db().insert(categories).values({ ...input, slug });
}

export async function updateCategory(id: string, input: Omit<CategoryInput, "tournamentId">): Promise<void> {
  const slug = slugify(input.name);
  const [taken] = await db().select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
  if (taken && taken.id !== id) throw new DomainError("Já existe uma categoria com esse nome.");
  await db().update(categories).set({ ...input, slug }).where(eq(categories.id, id));
}

export async function deleteCategory(id: string): Promise<void> {
  await db().delete(categories).where(eq(categories.id, id));
}
