import { isFinished, type MatchResult, type PairRef } from "./types";

export interface StandingAdjustmentInput {
  pairId: string;
  positionOverride: number | null;
  winsAdjust: number;
  lossesAdjust: number;
  pointsForAdjust: number;
  pointsAgainstAdjust: number;
  note: string | null;
}

export interface StandingRow {
  pair: PairRef;
  position: number;
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  balance: number;
  note: string | null;
}

/**
 * Calcula a tabela de um grupo a partir dos jogos finalizados.
 * Critérios: vitórias, saldo, pontos feitos, confronto direto, nome.
 * Ajustes manuais do admin somam nos números e `positionOverride` fixa a posição.
 */
export function computeGroupStandings(
  groupPairs: PairRef[],
  groupMatches: MatchResult[],
  adjustments: StandingAdjustmentInput[] = [],
): StandingRow[] {
  const adjByPair = new Map(adjustments.map((a) => [a.pairId, a]));
  const rows = new Map<string, StandingRow>();

  for (const pair of groupPairs) {
    rows.set(pair.id, {
      pair,
      position: 0,
      played: 0,
      wins: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      balance: 0,
      note: null,
    });
  }

  const finished = groupMatches.filter(isFinished);
  for (const match of finished) {
    const a = match.pairAId ? rows.get(match.pairAId) : undefined;
    const b = match.pairBId ? rows.get(match.pairBId) : undefined;
    if (!a || !b) continue;
    const scoreA = match.scoreA ?? 0;
    const scoreB = match.scoreB ?? 0;
    a.played++;
    b.played++;
    a.pointsFor += scoreA;
    a.pointsAgainst += scoreB;
    b.pointsFor += scoreB;
    b.pointsAgainst += scoreA;
    if (match.winnerPairId === a.pair.id) {
      a.wins++;
      b.losses++;
    } else {
      b.wins++;
      a.losses++;
    }
  }

  for (const row of rows.values()) {
    const adj = adjByPair.get(row.pair.id);
    if (adj) {
      row.wins += adj.winsAdjust;
      row.losses += adj.lossesAdjust;
      row.pointsFor += adj.pointsForAdjust;
      row.pointsAgainst += adj.pointsAgainstAdjust;
      row.note = adj.note;
    }
    row.balance = row.pointsFor - row.pointsAgainst;
  }

  const headToHeadWinner = (x: string, y: string): string | null => {
    const match = finished.find(
      (m) => (m.pairAId === x && m.pairBId === y) || (m.pairAId === y && m.pairBId === x),
    );
    return match?.winnerPairId ?? null;
  };

  const sorted = [...rows.values()].sort((x, y) => {
    if (y.wins !== x.wins) return y.wins - x.wins;
    if (y.balance !== x.balance) return y.balance - x.balance;
    if (y.pointsFor !== x.pointsFor) return y.pointsFor - x.pointsFor;
    const h2h = headToHeadWinner(x.pair.id, y.pair.id);
    if (h2h === x.pair.id) return -1;
    if (h2h === y.pair.id) return 1;
    return x.pair.name.localeCompare(y.pair.name, "pt-BR");
  });

  return applyPositionOverrides(sorted, adjByPair);
}

function applyPositionOverrides(
  sorted: StandingRow[],
  adjByPair: Map<string, StandingAdjustmentInput>,
): StandingRow[] {
  const total = sorted.length;
  const result: (StandingRow | undefined)[] = new Array(total);
  const floating: StandingRow[] = [];

  for (const row of sorted) {
    const wanted = adjByPair.get(row.pair.id)?.positionOverride;
    if (wanted && wanted >= 1 && wanted <= total && !result[wanted - 1]) {
      result[wanted - 1] = row;
    } else {
      floating.push(row);
    }
  }
  for (let i = 0; i < total; i++) {
    if (!result[i]) result[i] = floating.shift();
  }
  return result.map((row, i) => ({ ...(row as StandingRow), position: i + 1 }));
}
