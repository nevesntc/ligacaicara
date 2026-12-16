import { describe, expect, it } from "vitest";
import { planBracket, seedGroupQualifiers } from "../bracket";
import {
  bracketSizeFor,
  byeGames,
  drawGroups,
  drawKnockout,
  groupName,
  planGroupKnockout,
  scheduleGroupMatches,
  seededRng,
  shuffle,
  suggestGroupCount,
} from "../draw";

const range = (n: number) => Array.from({ length: n }, (_, i) => `P${i + 1}`);

describe("shuffle", () => {
  it("mantém os mesmos itens e não altera a lista original", () => {
    const items = range(10);
    const copy = [...items];
    const out = shuffle(items, seededRng(1));
    expect(items).toEqual(copy);
    expect([...out].sort()).toEqual([...items].sort());
  });

  it("com a mesma semente o sorteio se repete; com outra, muda", () => {
    expect(shuffle(range(12), seededRng(7))).toEqual(shuffle(range(12), seededRng(7)));
    expect(shuffle(range(12), seededRng(7))).not.toEqual(shuffle(range(12), seededRng(8)));
  });

  it("é realmente aleatório: cada dupla cai em cada posição", () => {
    const rng = seededRng(42);
    const firstPlace = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const first = shuffle(["a", "b", "c", "d"], rng)[0];
      firstPlace.set(first, (firstPlace.get(first) ?? 0) + 1);
    }
    for (const id of ["a", "b", "c", "d"]) expect(firstPlace.get(id)).toBeGreaterThan(850);
  });
});

describe("suggestGroupCount", () => {
  it.each([
    [0, 0],
    [1, 0],
    [2, 1],
    [3, 1],
    [5, 1],
    [6, 2],
    [7, 2],
    [8, 2],
    [10, 3],
    [12, 3],
    [13, 3],
    [16, 4],
    [20, 5],
    [24, 6],
  ])("%i duplas → %i grupos", (pairs, groups) => {
    expect(suggestGroupCount(pairs)).toBe(groups);
  });

  it("nunca sugere grupo com menos de 3 duplas", () => {
    for (let n = 3; n <= 64; n++) {
      const g = suggestGroupCount(n);
      expect(Math.floor(n / g)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("drawGroups", () => {
  it.each([
    [7, 2, [4, 3]],
    [10, 3, [4, 3, 3]],
    [12, 3, [4, 4, 4]],
    [13, 4, [4, 3, 3, 3]],
    [5, 1, [5]],
  ])("%i duplas em %i grupos → tamanhos %j", (n, g, sizes) => {
    const groups = drawGroups(range(n), g, seededRng(3));
    expect(groups.map((x) => x.length)).toEqual(sizes);
    expect(groups.flat().sort()).toEqual(range(n).sort());
  });

  it("recusa grupos com menos de 2 duplas ou quantidade inválida", () => {
    expect(() => drawGroups(range(5), 3)).toThrow();
    expect(() => drawGroups(range(5), 0)).toThrow();
  });

  it("sorteios diferentes geram grupos diferentes", () => {
    const a = drawGroups(range(12), 3, seededRng(1));
    const b = drawGroups(range(12), 3, seededRng(2));
    expect(a).not.toEqual(b);
  });

  it("nomeia grupos A, B, C...", () => {
    expect([0, 1, 2, 25].map(groupName)).toEqual(["A", "B", "C", "Z"]);
  });
});

describe("scheduleGroupMatches", () => {
  it("todos contra todos em cada grupo, numerados em sequência e intercalando grupos", () => {
    const games = scheduleGroupMatches([
      ["A1", "A2", "A3", "A4"],
      ["B1", "B2", "B3"],
    ]);
    // 4 duplas = 6 jogos; 3 duplas = 3 jogos.
    expect(games).toHaveLength(9);
    expect(games.map((g) => g.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(games[0].groupIndex).toBe(0);
    expect(games[1].groupIndex).toBe(1);
    const keys = games.map((g) => [g.a, g.b].sort().join("x"));
    expect(new Set(keys).size).toBe(9);
    expect(games.every((g) => g.a[0] === g.b[0])).toBe(true);
  });

  it("ninguém joga duas vezes na mesma rodada", () => {
    const games = scheduleGroupMatches([range(5)]);
    const byRound = new Map<number, string[]>();
    for (const g of games) byRound.set(g.round, [...(byRound.get(g.round) ?? []), g.a, g.b]);
    for (const players of byRound.values()) expect(new Set(players).size).toBe(players.length);
  });

  it("sem grupos ou grupo de 1 não gera jogos", () => {
    expect(scheduleGroupMatches([])).toEqual([]);
    expect(scheduleGroupMatches([["X"]])).toEqual([]);
  });
});

describe("bracketSizeFor", () => {
  it.each([
    [1, null],
    [2, 2],
    [3, 4],
    [4, 4],
    [5, 8],
    [8, 8],
    [9, 16],
    [16, 16],
    [17, null],
  ])("%i duplas → chave de %s", (n, size) => {
    expect(bracketSizeFor(n)).toBe(size);
  });
});

describe("drawKnockout", () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 15, 16])("%i duplas: todas entram, BYEs só contra dupla", (n) => {
    const { size, games } = drawKnockout(range(n), seededRng(n));
    expect(games).toHaveLength(size / 2);
    const placed = games.flat().filter((x): x is string => x !== null);
    expect(placed.sort()).toEqual(range(n).sort());
    expect(games.every(([a, b]) => a !== null || b !== null)).toBe(true);
    expect(byeGames(games)).toHaveLength(size - n);
  });

  it("recusa menos de 2 ou mais de 16 duplas", () => {
    expect(() => drawKnockout(["só"])).toThrow();
    expect(() => drawKnockout(range(17))).toThrow(/16/);
  });

  it("BYEs ficam espalhados: com 5 duplas, nenhuma metade da chave fica com 3 BYEs", () => {
    const { games } = drawKnockout(range(5), seededRng(9));
    const byes = byeGames(games);
    const top = byes.filter((i) => i < 2).length;
    expect(Math.abs(top - (byes.length - top))).toBeLessThanOrEqual(1);
  });
});

describe("planGroupKnockout / seedGroupQualifiers", () => {
  const labels = (plan: ReturnType<typeof planGroupKnockout>) => plan.games.map(([a, b]) => [a?.item ?? "BYE", b?.item ?? "BYE"]);

  it("2 grupos, 2 classificados: semifinal cruzada", () => {
    const plan = planGroupKnockout([{ name: "A", size: 4 }, { name: "B", size: 4 }], 2);
    expect(plan.size).toBe(4);
    expect(labels(plan)).toEqual([
      ["1º A", "2º B"],
      ["1º B", "2º A"],
    ]);
  });

  it("3 grupos, 2 classificados: chave de 8 com 2 BYEs e sem confronto do mesmo grupo", () => {
    const plan = planGroupKnockout(
      ["A", "B", "C"].map((name) => ({ name, size: 3 })),
      2,
    );
    expect(plan.size).toBe(8);
    expect(plan.qualifiers).toBe(6);
    expect(byeGames(plan.games)).toHaveLength(2);
    // BYEs vão para os melhores 1ºs colocados.
    for (const i of byeGames(plan.games)) expect(plan.games[i].find(Boolean)!.position).toBe(1);
    for (const [a, b] of plan.games) if (a && b) expect(a.groupIndex).not.toBe(b.groupIndex);
  });

  it("nunca há confronto do mesmo grupo na 1ª rodada quando dá para evitar", () => {
    for (let groups = 2; groups <= 8; groups++) {
      for (const perGroup of [1, 2, 3, 4]) {
        if (groups * perGroup > 16 || groups * perGroup < 2) continue;
        const plan = planGroupKnockout(
          Array.from({ length: groups }, (_, i) => ({ name: groupName(i), size: 4 })),
          perGroup,
        );
        const clashes = plan.games.filter(([a, b]) => a && b && a.groupIndex === b.groupIndex);
        expect(clashes, `${groups} grupos x ${perGroup}`).toEqual([]);
        expect(plan.games.flat().filter(Boolean)).toHaveLength(groups * perGroup);
      }
    }
  });

  it("grupo menor que o número de classificados entrega só quem existe", () => {
    const plan = planGroupKnockout([{ name: "A", size: 4 }, { name: "B", size: 2 }], 3);
    expect(plan.qualifiers).toBe(5);
    expect(plan.size).toBe(8);
  });

  it("recusa mata-mata com menos de 2 ou mais de 16 classificados", () => {
    expect(() => planGroupKnockout([{ name: "A", size: 4 }], 1)).toThrow();
    expect(() => planGroupKnockout(Array.from({ length: 9 }, (_, i) => ({ name: groupName(i), size: 4 })), 2)).toThrow(/16/);
  });

  it("seedGroupQualifiers mantém A1xB4, B2xA3... com 2 grupos", () => {
    const q = ["A", "B"].flatMap((g, gi) => [1, 2, 3, 4].map((pos) => ({ item: `${g}${pos}`, position: pos, groupIndex: gi })));
    expect(seedGroupQualifiers(q, 8)).toEqual([
      ["A1", "B4"],
      ["B2", "A3"],
      ["B1", "A4"],
      ["A2", "B3"],
    ]);
  });

  it("a estrutura da chave tem um jogo de 1ª rodada para cada par sorteado", () => {
    for (const size of [2, 4, 8, 16] as const) {
      const first = planBracket(size, true).filter((p) => !planBracket(size, true).some((q) => q.next?.key === p.key) && p.phase !== "third_place");
      expect(first).toHaveLength(size / 2);
    }
  });
});
