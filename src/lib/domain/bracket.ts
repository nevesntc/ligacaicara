import type { Phase } from "./types";

export type BracketSize = 2 | 4 | 8 | 16;
export const BRACKET_SIZES: BracketSize[] = [2, 4, 8, 16];

export interface BracketMatchPlan {
  key: string;
  phase: Phase;
  slot: number;
  label: string;
  next?: { key: string; side: "a" | "b" };
  loserNext?: { key: string; side: "a" | "b" };
}

const PHASES_BY_SIZE: Record<BracketSize, Phase[]> = {
  2: ["final"],
  4: ["semifinal", "final"],
  8: ["quarterfinal", "semifinal", "final"],
  16: ["round_of_16", "quarterfinal", "semifinal", "final"],
};

const ROUND_LABEL: Partial<Record<Phase, string>> = {
  round_of_16: "Oitavas",
  quarterfinal: "Quartas",
  semifinal: "Semifinal",
};

/**
 * Monta a estrutura do mata-mata: quais jogos existem e para onde
 * vencedor (e perdedor das semis, se houver disputa de 3º) avançam.
 */
export function planBracket(size: BracketSize, withThirdPlace: boolean): BracketMatchPlan[] {
  const phases = PHASES_BY_SIZE[size];
  const plan: BracketMatchPlan[] = [];
  const hasThird = withThirdPlace && size >= 4;

  phases.forEach((phase, roundIndex) => {
    const count = size / 2 ** (roundIndex + 1);
    const nextPhase = phases[roundIndex + 1];
    for (let slot = 0; slot < count; slot++) {
      const item: BracketMatchPlan = {
        key: `${phase}-${slot}`,
        phase,
        slot,
        label: phase === "final" ? "Final" : `${ROUND_LABEL[phase]} ${slot + 1}`,
      };
      if (nextPhase) {
        item.next = { key: `${nextPhase}-${Math.floor(slot / 2)}`, side: slot % 2 === 0 ? "a" : "b" };
      }
      if (phase === "semifinal" && hasThird) {
        item.loserNext = { key: "third_place-0", side: slot % 2 === 0 ? "a" : "b" };
      }
      plan.push(item);
    }
  });

  if (hasThird) {
    plan.push({ key: "third_place-0", phase: "third_place", slot: 0, label: "Disputa de 3º lugar" });
  }
  return plan;
}

/** Ordem clássica de cabeças de chave: 1x8, 4x5, 2x7, 3x6 (para 8). */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const total = order.length * 2 + 1;
    order = order.flatMap((seed) => [seed, total - seed]);
  }
  return order;
}

export interface QualifiedEntry<T> {
  item: T;
  /** Posição no grupo (1 = primeiro). */
  position: number;
  /** Índice do grupo (A = 0, B = 1...). */
  groupIndex: number;
}

/**
 * Distribui os classificados nos jogos da 1ª rodada do mata-mata.
 * Ordena por posição e depois por grupo (A1, B1, A2, B2...) e cruza 1º x último.
 * Com 2 grupos e 8 vagas gera: A1xB4, B2xA3, B1xA4, A2xB3.
 */
export function seedFirstRound<T>(qualified: QualifiedEntry<T>[], size: BracketSize): [T | null, T | null][] {
  const ranked = [...qualified]
    .sort((x, y) => x.position - y.position || x.groupIndex - y.groupIndex)
    .slice(0, size);
  const order = seedOrder(size);
  const games: [T | null, T | null][] = [];
  for (let i = 0; i < order.length; i += 2) {
    games.push([ranked[order[i] - 1]?.item ?? null, ranked[order[i + 1] - 1]?.item ?? null]);
  }
  return games;
}

/**
 * Igual a `seedFirstRound`, mas evita que duas duplas do mesmo grupo se
 * enfrentem logo na 1ª rodada (acontece com 3, 5, 6... grupos): troca o lado
 * mais fraco com o de outro jogo sempre que a troca resolve sem criar outro choque.
 */
export function seedGroupQualifiers<T>(qualified: QualifiedEntry<T>[], size: BracketSize): [T | null, T | null][] {
  const entries = seedFirstRound(
    qualified.map((q) => ({ ...q, item: q })),
    size,
  );
  const sameGroup = ([a, b]: [QualifiedEntry<T> | null, QualifiedEntry<T> | null]) => !!a && !!b && a.groupIndex === b.groupIndex;
  for (let i = 0; i < entries.length; i++) {
    if (!sameGroup(entries[i])) continue;
    for (let j = 0; j < entries.length; j++) {
      if (j === i || !entries[j][1]) continue;
      const a: [QualifiedEntry<T> | null, QualifiedEntry<T> | null] = [entries[i][0], entries[j][1]];
      const b: [QualifiedEntry<T> | null, QualifiedEntry<T> | null] = [entries[j][0], entries[i][1]];
      if (!sameGroup(a) && !sameGroup(b)) {
        entries[i] = a;
        entries[j] = b;
        break;
      }
    }
  }
  return entries.map(([a, b]) => [a?.item ?? null, b?.item ?? null]);
}
