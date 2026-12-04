/**
 * Gera as rodadas de um "todos contra todos" pelo método do círculo.
 * Com número ímpar de duplas, uma descansa em cada rodada.
 */
export interface RoundRobinRound<T> {
  round: number;
  games: [T, T][];
  resting: T | null;
}

export function roundRobin<T>(items: T[]): RoundRobinRound<T>[] {
  if (items.length < 2) return [];
  const slots: (T | null)[] = [...items];
  if (slots.length % 2 === 1) slots.push(null);

  const n = slots.length;
  const rounds: RoundRobinRound<T>[] = [];
  let rotation = [...slots];

  for (let r = 0; r < n - 1; r++) {
    const games: [T, T][] = [];
    let resting: T | null = null;
    for (let i = 0; i < n / 2; i++) {
      const home = rotation[i];
      const away = rotation[n - 1 - i];
      if (home === null) resting = away;
      else if (away === null) resting = home;
      else games.push([home, away]);
    }
    rounds.push({ round: r + 1, games, resting });
    // Fixa o primeiro e gira o restante.
    rotation = [rotation[0], rotation[n - 1], ...rotation.slice(1, n - 1)];
  }
  return rounds;
}
