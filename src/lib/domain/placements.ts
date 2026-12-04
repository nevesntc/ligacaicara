import { isFinished, loserOf, type MatchResult, type PairRef } from "./types";

export interface PlacementOverride {
  pairId: string;
  position: number | null;
  label: string | null;
}

export interface Placement {
  pair: PairRef;
  position: number;
  label: string;
  /** Destaque visual para pódio. */
  podium: boolean;
}

const ELIMINATION_LABEL: Record<string, string> = {
  round_of_16: "Eliminada nas oitavas",
  quarterfinal: "Eliminada nas quartas",
  semifinal: "Semifinalista",
};

/**
 * Classificação final da categoria derivada do mata-mata e da fase de grupos.
 * `overrides` permitem que o admin fixe posição e/ou texto de qualquer dupla.
 *
 * `groupRank` informa a campanha de cada dupla para desempatar quem caiu na mesma fase.
 */
export function computePlacements(
  allPairs: PairRef[],
  matches: MatchResult[],
  groupRank: Map<string, { position: number; wins: number; balance: number }>,
  overrides: PlacementOverride[] = [],
): Placement[] {
  const byId = new Map(allPairs.map((p) => [p.id, p]));
  const placed = new Set<string>();
  const derived: { pairId: string; label: string; podium: boolean }[] = [];
  const push = (pairId: string | null, label: string, podium = false) => {
    if (!pairId || placed.has(pairId) || !byId.has(pairId)) return;
    placed.add(pairId);
    derived.push({ pairId, label, podium });
  };

  const find = (phase: MatchResult["phase"]) => matches.filter((m) => m.phase === phase);
  const final = find("final")[0];
  const third = find("third_place")[0];

  if (final && isFinished(final)) {
    push(final.winnerPairId, "Campeã", true);
    push(loserOf(final), "Vice-campeã", true);
  }
  if (third && isFinished(third)) {
    push(third.winnerPairId, "3º lugar", true);
    push(loserOf(third), "4º lugar");
  }

  const byCampaign = (ids: string[]) =>
    [...ids].sort((x, y) => {
      const a = groupRank.get(x);
      const b = groupRank.get(y);
      if (!a || !b) return 0;
      return a.position - b.position || b.wins - a.wins || b.balance - a.balance;
    });

  for (const phase of ["semifinal", "quarterfinal", "round_of_16"] as const) {
    const losers = find(phase)
      .map(loserOf)
      .filter((id): id is string => id !== null);
    for (const id of byCampaign(losers)) push(id, ELIMINATION_LABEL[phase], phase === "semifinal" && !third);
  }

  const knockoutPairs = new Set(
    matches.filter((m) => m.phase !== "group").flatMap((m) => [m.pairAId, m.pairBId]),
  );
  const groupStageDone = matches.some((m) => m.phase !== "group" && (m.pairAId || m.pairBId));
  const rest = byCampaign(allPairs.map((p) => p.id).filter((id) => !placed.has(id)));
  for (const id of rest) {
    const inKnockout = knockoutPairs.has(id);
    const label = !groupStageDone || inKnockout ? "Em disputa" : "Eliminada na fase de grupos";
    push(id, label);
  }

  return applyOverrides(derived, byId, overrides);
}

function applyOverrides(
  derived: { pairId: string; label: string; podium: boolean }[],
  byId: Map<string, PairRef>,
  overrides: PlacementOverride[],
): Placement[] {
  const ov = new Map(overrides.map((o) => [o.pairId, o]));
  const total = derived.length;
  const slots: (typeof derived)[number][] = new Array(total);
  const floating: typeof derived = [];

  for (const entry of derived) {
    const wanted = ov.get(entry.pairId)?.position;
    if (wanted && wanted >= 1 && wanted <= total && !slots[wanted - 1]) slots[wanted - 1] = entry;
    else floating.push(entry);
  }
  for (let i = 0; i < total; i++) if (!slots[i]) slots[i] = floating.shift()!;

  return slots.map((entry, i) => {
    const label = ov.get(entry.pairId)?.label || entry.label;
    return {
      pair: byId.get(entry.pairId)!,
      position: i + 1,
      label,
      podium: entry.podium || (ov.get(entry.pairId)?.position ?? Infinity) <= 3,
    };
  });
}
