import { seedFirstRound, seedGroupQualifiers, type BracketSize, type QualifiedEntry } from "./bracket";
import { roundRobin } from "./round-robin";

/**
 * Sorteios do torneio (fase de grupos e chave direta). Funções puras, usadas
 * igual pelo torneio oficial e pela simulação. O sorteio recebe a função de
 * aleatoriedade para que os testes possam repetir um resultado.
 */
export type Rng = () => number;

/** Gerador com semente (mulberry32): mesmo número, mesmo sorteio. Só para testes. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Embaralha sem alterar a lista original (Fisher–Yates). */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Nome do grupo pela posição: 0 → A, 1 → B, ... 25 → Z. */
export function groupName(index: number): string {
  return String.fromCharCode(65 + index);
}

export const MAX_GROUPS = 16;

/**
 * Quantidade de grupos sugerida: grupos de 4 sempre que possível e nunca
 * grupo com menos de 3 duplas (exceto quando só há 2 duplas no total).
 */
export function suggestGroupCount(pairCount: number): number {
  if (pairCount < 2) return 0;
  let groups = Math.max(1, Math.round(pairCount / 4));
  while (groups > 1 && Math.floor(pairCount / groups) < 3) groups--;
  return Math.min(groups, MAX_GROUPS);
}

/**
 * Sorteia as duplas nos grupos. Embaralha e distribui uma a uma (A, B, C, A, B...),
 * então os tamanhos diferem no máximo em 1 e os primeiros grupos ficam com a sobra.
 */
export function drawGroups<T>(items: readonly T[], groupCount: number, rng: Rng = Math.random): T[][] {
  if (!Number.isInteger(groupCount) || groupCount < 1) throw new Error("Quantidade de grupos inválida.");
  if (groupCount > items.length / 2) throw new Error("Cada grupo precisa de pelo menos 2 duplas.");
  const groups: T[][] = Array.from({ length: groupCount }, () => []);
  shuffle(items, rng).forEach((item, i) => groups[i % groupCount].push(item));
  return groups;
}

export interface ScheduledGroupMatch<T> {
  groupIndex: number;
  round: number;
  /** Número do jogo na grade (1, 2, 3...). */
  number: number;
  a: T;
  b: T;
}

/**
 * Jogos da fase de grupos (todos contra todos em cada grupo), intercalando os
 * grupos por rodada como numa grade de quadra: J1 grupo A, J2 grupo B...
 */
export function scheduleGroupMatches<T>(groups: readonly (readonly T[])[]): ScheduledGroupMatch<T>[] {
  const schedule = groups.map((g) => roundRobin([...g]));
  const maxRounds = Math.max(0, ...schedule.map((s) => s.length));
  const maxGames = Math.max(0, ...schedule.flatMap((s) => s.map((r) => r.games.length)));
  const out: ScheduledGroupMatch<T>[] = [];
  let number = 1;
  for (let r = 0; r < maxRounds; r++) {
    for (let gi = 0; gi < maxGames; gi++) {
      schedule.forEach((rounds, groupIndex) => {
        const game = rounds[r]?.games[gi];
        if (game) out.push({ groupIndex, round: r + 1, number: number++, a: game[0], b: game[1] });
      });
    }
  }
  return out;
}

/** Menor chave (2, 4, 8 ou 16) que cabe as duplas; null se não houver chave possível. */
export function bracketSizeFor(count: number): BracketSize | null {
  if (count < 2 || count > 16) return null;
  return ([2, 4, 8, 16] as const).find((size) => size >= count)!;
}

/**
 * Chave direta (sem fase de grupos): sorteia a ordem das duplas e monta a
 * 1ª rodada. Se não fechar 2/4/8/16, as vagas que sobram viram BYE (null),
 * espalhadas pela chave para que nunca haja jogo de BYE contra BYE.
 */
export function drawKnockout<T>(items: readonly T[], rng: Rng = Math.random): { size: BracketSize; games: [T | null, T | null][] } {
  const size = bracketSizeFor(items.length);
  if (!size) throw new Error(items.length < 2 ? "São necessárias pelo menos 2 duplas." : "A chave direta aceita até 16 duplas. Use a fase de grupos.");
  const ranked = shuffle(items, rng).map((item, i) => ({ item, position: i + 1, groupIndex: 0 }));
  return { size, games: seedFirstRound(ranked, size) };
}

export interface GroupQualifierPlan {
  size: BracketSize;
  /** 1ª rodada com os rótulos de origem ("1º A", "2º B") e null = BYE. */
  games: [QualifiedEntry<string> | null, QualifiedEntry<string> | null][];
  qualifiers: number;
}

/**
 * Mata-mata a partir dos grupos: os `perGroup` primeiros de cada grupo se
 * classificam e cruzam 1º contra último (A1 x B2...). Vagas sobrando viram BYE
 * para os melhores colocados.
 */
export function planGroupKnockout(groups: readonly { name: string; size: number }[], perGroup: number): GroupQualifierPlan {
  const entries: QualifiedEntry<QualifiedEntry<string>>[] = [];
  groups.forEach((g, groupIndex) => {
    for (let position = 1; position <= Math.min(perGroup, g.size); position++) {
      const entry = { item: `${position}º ${g.name}`, position, groupIndex };
      entries.push({ item: entry, position, groupIndex });
    }
  });
  const size = bracketSizeFor(entries.length);
  if (!size) {
    throw new Error(entries.length < 2 ? "Classifique pelo menos 2 duplas para o mata-mata." : "O mata-mata aceita até 16 classificados.");
  }
  return { size, games: seedGroupQualifiers(entries, size), qualifiers: entries.length };
}

/** Índices dos jogos da 1ª rodada que são BYE (só um lado tem dupla). */
export function byeGames<T>(games: readonly [T | null, T | null][]): number[] {
  return games.flatMap(([a, b], i) => ((a === null) !== (b === null) ? [i] : []));
}
