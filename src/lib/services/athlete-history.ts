import "server-only";
import { eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { pairs, tournaments, categories } from "@/lib/db/schema";
import { loadCategoryBoard } from "./board";
import { listUserRegistrations } from "./registrations";

/**
 * Inscrições do atleta com o que aconteceu em cada uma:
 * evento/etapa, dupla formada pelo admin e colocação final (quando houver).
 */
export async function getAthleteHistory(userId: string) {
  const regs = await listUserRegistrations(userId);
  if (regs.length === 0) return [];
  const regIds = regs.map((r) => r.id);

  const [pairRows, tournamentRows] = await Promise.all([
    db()
      .select()
      .from(pairs)
      .where(or(inArray(pairs.player1RegistrationId, regIds), inArray(pairs.player2RegistrationId, regIds))),
    db()
      .select({ categoryId: categories.id, tournamentName: tournaments.name })
      .from(categories)
      .innerJoin(tournaments, eq(tournaments.id, categories.tournamentId))
      .where(inArray(categories.id, regs.map((r) => r.categoryId))),
  ]);

  const boards = new Map(
    await Promise.all(
      [...new Set(pairRows.map((p) => p.categoryId))].map(async (id) => [id, await loadCategoryBoard(id)] as const),
    ),
  );
  const tournamentOf = new Map(tournamentRows.map((t) => [t.categoryId, t.tournamentName]));

  return regs.map((reg) => {
    const pair = pairRows.find((p) => p.player1RegistrationId === reg.id || p.player2RegistrationId === reg.id) ?? null;
    const board = pair ? boards.get(pair.categoryId) : null;
    const placement = pair && board ? board.placements.find((pl) => pl.pair.id === pair.id) ?? null : null;
    const record = pair && board ? board.record.get(pair.id) ?? null : null;
    return {
      ...reg,
      tournamentName: tournamentOf.get(reg.categoryId) ?? "",
      pairName: pair?.name ?? null,
      partners: pair && board ? board.players.get(pair.id) ?? [] : [],
      placement: placement && placement.label !== "Em disputa" ? { position: placement.position, label: placement.label, podium: placement.podium } : null,
      record,
    };
  });
}
