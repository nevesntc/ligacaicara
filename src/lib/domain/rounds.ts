/** Agrupa jogos de um grupo por rodada e indica quem descansa em cada uma. */
export function roundsOf<M extends { round: number | null; number: number; pairAId: string | null; pairBId: string | null }, P extends { id: string }>(
  matches: M[],
  pairs: P[],
): { round: number; matches: M[]; resting: P[] }[] {
  const byRound = new Map<number, M[]>();
  for (const m of [...matches].sort((a, b) => a.number - b.number)) {
    const r = m.round ?? 0;
    byRound.set(r, [...(byRound.get(r) ?? []), m]);
  }
  return [...byRound.entries()]
    .sort(([a], [b]) => a - b)
    .map(([round, list]) => {
      const playing = new Set(list.flatMap((m) => [m.pairAId, m.pairBId]));
      return { round, matches: list, resting: pairs.filter((p) => !playing.has(p.id)) };
    });
}
