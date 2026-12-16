import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  categories,
  groups,
  matches,
  pairs,
  registrations,
  standingAdjustments,
  users,
  type Category,
  type Group,
  type Match,
  type Pair,
  type StandingAdjustment,
} from "@/lib/db/schema";
import { photoUrl } from "@/lib/domain/image";
import { computePlacements, type Placement } from "@/lib/domain/placements";
import { computeGroupStandings, type StandingRow } from "@/lib/domain/standings";
import { PHASE_SHORT, isFinished, type PairRef, type PlayerInfo } from "@/lib/domain/types";

/**
 * "Quadro" completo de uma categoria: tudo que as abas públicas e o painel
 * precisam, calculado uma única vez a partir do banco.
 */
export interface GroupStandings {
  group: Group;
  rows: (StandingRow & { qualifierNote: string | null; eliminated: boolean })[];
}

export interface CategoryBoard {
  category: Category;
  groups: Group[];
  pairs: Pair[];
  pairsById: Map<string, Pair>;
  matches: Match[];
  adjustments: StandingAdjustment[];
  standings: GroupStandings[];
  placements: Placement[];
  record: Map<string, { wins: number; losses: number }>;
  /** Atletas de cada dupla (nome + foto), para as bolinhas. */
  players: Map<string, PlayerInfo[]>;
  podium: { first: Pair | null; second: Pair | null; third: Pair | null; fourth: Pair | null };
}

const toPairRef = (p: Pair): PairRef => ({ id: p.id, name: p.name, seed: p.seed, groupId: p.groupId });

export async function loadCategoryBoard(categoryId: string): Promise<CategoryBoard | null> {
  const [category] = await db().select().from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!category) return null;

  const [groupRows, pairRows, matchRows] = await Promise.all([
    db().select().from(groups).where(eq(groups.categoryId, categoryId)).orderBy(asc(groups.sortOrder), asc(groups.name)),
    db().select().from(pairs).where(eq(pairs.categoryId, categoryId)).orderBy(asc(pairs.seed), asc(pairs.name)),
    db().select().from(matches).where(eq(matches.categoryId, categoryId)).orderBy(asc(matches.number)),
  ]);
  const pairIds = pairRows.map((p) => p.id);
  const regIds = pairRows.flatMap((p) => [p.player1RegistrationId, p.player2RegistrationId]).filter((id): id is string => !!id);
  // Duplas da simulação apontam direto para o cadastro do atleta (sem inscrição).
  const userIds = pairRows.flatMap((p) => [p.player1UserId, p.player2UserId]).filter((id): id is string => !!id);
  const [adjustmentRows, athleteRows, userRows] = await Promise.all([
    pairIds.length ? db().select().from(standingAdjustments).where(inArray(standingAdjustments.pairId, pairIds)) : [],
    regIds.length
      ? db()
          .select({
            registrationId: registrations.id,
            status: registrations.status,
            userId: users.id,
            name: users.name,
            photoUpdatedAt: users.photoUpdatedAt,
          })
          .from(registrations)
          .innerJoin(users, eq(users.id, registrations.userId))
          .where(inArray(registrations.id, regIds))
      : [],
    userIds.length
      ? db().select({ userId: users.id, name: users.name, photoUpdatedAt: users.photoUpdatedAt }).from(users).where(inArray(users.id, userIds))
      : [],
  ]);

  const athleteByReg = new Map<string, PlayerInfo>(
    athleteRows.map((a) => [a.registrationId, { name: a.name, photoUrl: photoUrl(a.userId, a.photoUpdatedAt), paymentStatus: a.status }]),
  );
  const athleteByUser = new Map<string, PlayerInfo>(userRows.map((u) => [u.userId, { name: u.name, photoUrl: photoUrl(u.userId, u.photoUpdatedAt) }]));
  const players = new Map<string, PlayerInfo[]>();
  for (const pair of pairRows) {
    const linked = [
      ...[pair.player1RegistrationId, pair.player2RegistrationId].map((id) => (id ? athleteByReg.get(id) : undefined)),
      ...[pair.player1UserId, pair.player2UserId].map((id) => (id ? athleteByUser.get(id) : undefined)),
    ].filter((p): p is PlayerInfo => !!p);
    // Dupla avulsa (sem cadastro): usa as partes do nome "Fulano e Ciclano".
    players.set(pair.id, linked.length ? linked : pair.name.split(/\s+e\s+/i).slice(0, 2).map((name) => ({ name, photoUrl: null })));
  }

  return buildBoard(category, groupRows, pairRows, matchRows, adjustmentRows, players);
}

export function buildBoard(
  category: Category,
  groupRows: Group[],
  pairRows: Pair[],
  matchRows: Match[],
  adjustmentRows: StandingAdjustment[],
  players: Map<string, PlayerInfo[]> = new Map(),
): CategoryBoard {
  const pairsById = new Map(pairRows.map((p) => [p.id, p]));
  const knockout = matchRows.filter((m) => m.phase !== "group");
  const knockoutStarted = knockout.some((m) => m.pairAId || m.pairBId);

  const standings: GroupStandings[] = groupRows.map((group) => {
    const rows = computeGroupStandings(
      pairRows.filter((p) => p.groupId === group.id).map(toPairRef),
      matchRows.filter((m) => m.phase === "group" && m.groupId === group.id),
      adjustmentRows,
    );
    return {
      group,
      rows: rows.map((row) => {
        const firstKo = knockout.find((m) => m.pairAId === row.pair.id || m.pairBId === row.pair.id);
        let qualifierNote: string | null = null;
        if (firstKo) {
          const opponentId = firstKo.pairAId === row.pair.id ? firstKo.pairBId : firstKo.pairAId;
          const opponent = opponentId ? pairsById.get(opponentId) : null;
          const versus = opponent ? opponent.seed ?? opponent.name : "a definir";
          qualifierNote = `${PHASE_SHORT[firstKo.phase].toUpperCase()}: X ${versus} (J${firstKo.number})`;
        }
        return {
          ...row,
          note: row.note,
          qualifierNote,
          eliminated: knockoutStarted && !firstKo,
        };
      }),
    };
  });

  const groupRank = new Map<string, { position: number; wins: number; balance: number }>();
  for (const g of standings) for (const r of g.rows) groupRank.set(r.pair.id, r);

  const placements = computePlacements(
    pairRows.map(toPairRef),
    matchRows,
    groupRank,
    pairRows.map((p) => ({ pairId: p.id, position: p.finalPositionOverride, label: p.finalLabelOverride })),
  );

  const record = new Map<string, { wins: number; losses: number }>();
  for (const p of pairRows) record.set(p.id, { wins: 0, losses: 0 });
  for (const m of matchRows) {
    if (!isFinished(m)) continue;
    const loser = m.winnerPairId === m.pairAId ? m.pairBId : m.pairAId;
    // BYE (sem adversário) não conta como vitória.
    if (!loser) continue;
    const w = record.get(m.winnerPairId!);
    const l = loser ? record.get(loser) : undefined;
    if (w) w.wins++;
    if (l) l.losses++;
  }

  // Pódio só aparece quando a campeã está definida (pela final ou pelo admin).
  const hasChampion = placements[0]?.podium === true;
  const atPosition = (index: number) => {
    const entry = placements[index];
    if (!hasChampion || !entry || entry.label === "Em disputa" || entry.label.includes("grupos")) return null;
    return pairsById.get(entry.pair.id) ?? null;
  };

  return {
    category,
    groups: groupRows,
    pairs: pairRows,
    pairsById,
    matches: matchRows,
    adjustments: adjustmentRows,
    standings,
    placements,
    record,
    players,
    podium: {
      first: atPosition(0),
      second: atPosition(1),
      third: atPosition(2),
      fourth: atPosition(3),
    },
  };
}
