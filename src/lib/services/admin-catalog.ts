import "server-only";
import { and, count, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { categories, registrations, tournaments, type CategoryStatus } from "@/lib/db/schema";
import { DomainError } from "./errors";
import { slugify } from "./slug";

/** Escrita de eventos e categorias (somente painel do admin). */

export interface TournamentInput {
  name: string;
  location: string;
  city: string;
  startsOn: string;
  endsOn: string;
  description: string | null;
}

function checkDates(input: TournamentInput): void {
  if (input.endsOn < input.startsOn) throw new DomainError("A data de fim não pode ser antes do início.");
}

async function tournamentSlugFor(name: string, excludeId?: string): Promise<string> {
  const slug = slugify(name);
  if (!slug) throw new DomainError("Informe um nome com letras ou números.");
  const [taken] = await db().select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.slug, slug)).limit(1);
  if (taken && taken.id !== excludeId) throw new DomainError("Já existe um evento com esse nome.");
  return slug;
}

export async function createTournament(input: TournamentInput): Promise<string> {
  checkDates(input);
  const slug = await tournamentSlugFor(input.name);
  const [row] = await db().insert(tournaments).values({ ...input, slug }).returning({ id: tournaments.id });
  return row.id;
}

/** Atualiza os dados do evento. O endereço público (/evento/...) acompanha o nome. */
export async function updateTournament(id: string, input: TournamentInput): Promise<void> {
  checkDates(input);
  const slug = await tournamentSlugFor(input.name, id);
  await db().update(tournaments).set({ ...input, slug }).where(eq(tournaments.id, id));
}

export async function setTournamentArchived(id: string, archived: boolean): Promise<void> {
  await db().update(tournaments).set({ archived }).where(eq(tournaments.id, id));
}

/**
 * Exclui o evento com categorias, inscrições, duplas e jogos. Recusa se houver
 * inscrição paga, para não perder o registro de pagamentos: nesse caso, arquive.
 */
export async function deleteTournament(id: string): Promise<void> {
  const catIds = (await db().select({ id: categories.id }).from(categories).where(eq(categories.tournamentId, id))).map((c) => c.id);
  if (catIds.length > 0) {
    const [paid] = await db()
      .select({ n: count() })
      .from(registrations)
      .where(and(inArray(registrations.categoryId, catIds), eq(registrations.status, "paid")));
    if (paid.n > 0) {
      throw new DomainError(
        `Este evento tem ${paid.n} inscrição(ões) paga(s). Arquive o evento para tirá-lo do site sem perder o histórico de pagamentos.`,
      );
    }
  }
  await db().delete(tournaments).where(eq(tournaments.id, id));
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

/**
 * Endereço da categoria (/categoria/...). Usa só o nome quando está livre; se
 * outro evento já tem uma categoria com o mesmo nome, acrescenta o do evento.
 */
async function categorySlugFor(name: string, tournamentId: string, excludeId?: string): Promise<string> {
  const base = slugify(name);
  if (!base) throw new DomainError("Informe um nome com letras ou números.");
  const siblings = await db()
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(and(eq(categories.tournamentId, tournamentId), isNull(categories.simulationOfId), excludeId ? ne(categories.id, excludeId) : undefined));
  if (siblings.some((c) => slugify(c.name) === base)) throw new DomainError("Já existe uma categoria com esse nome neste evento.");

  const [event] = await db().select({ slug: tournaments.slug }).from(tournaments).where(eq(tournaments.id, tournamentId)).limit(1);
  if (!event) throw new DomainError("Evento não encontrado.");
  for (const candidate of [base, `${base}-${event.slug}`]) {
    const [taken] = await db().select({ id: categories.id }).from(categories).where(eq(categories.slug, candidate)).limit(1);
    if (!taken || taken.id === excludeId) return candidate;
  }
  throw new DomainError("Já existe uma categoria com esse nome.");
}

export async function createCategory(input: CategoryInput): Promise<void> {
  const slug = await categorySlugFor(input.name, input.tournamentId);
  await db().insert(categories).values({ ...input, slug });
}

export async function updateCategory(id: string, input: Omit<CategoryInput, "tournamentId">): Promise<void> {
  const [current] = await db()
    .select({ tournamentId: categories.tournamentId, name: categories.name, slug: categories.slug, simulationOfId: categories.simulationOfId })
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);
  if (!current || current.simulationOfId) throw new DomainError("Categoria não encontrada.");
  // Mantém o endereço se o nome não mudou (não quebra links já divulgados).
  const slug = current.name === input.name ? current.slug : await categorySlugFor(input.name, current.tournamentId, id);
  await db().update(categories).set({ ...input, slug }).where(eq(categories.id, id));
  // A simulação acompanha nome, dia, horário e pontos da categoria real (o resto é dela).
  await db()
    .update(categories)
    .set({ name: input.name, day: input.day, startTime: input.startTime, pointsToWin: input.pointsToWin })
    .where(eq(categories.simulationOfId, id));
}

export async function deleteCategory(id: string): Promise<void> {
  await db().delete(categories).where(eq(categories.id, id));
}
