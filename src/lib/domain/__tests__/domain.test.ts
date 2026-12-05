import { describe, expect, it } from "vitest";
import { planBracket, seedFirstRound, seedOrder } from "../bracket";
import { mpDetailLabel, mpStatusLabel, registrationStatusFor } from "../payment-status";
import { computePlacements } from "../placements";
import { roundRobin } from "../round-robin";
import { computeGroupStandings } from "../standings";
import type { MatchResult, PairRef } from "../types";

const pair = (id: string, groupId = "g1"): PairRef => ({ id, name: `Dupla ${id}`, seed: id, groupId });

let n = 0;
const match = (a: string, b: string, sa: number, sb: number, extra: Partial<MatchResult> = {}): MatchResult => ({
  id: `m${++n}`,
  number: n,
  phase: "group",
  groupId: "g1",
  slot: null,
  pairAId: a,
  pairBId: b,
  scoreA: sa,
  scoreB: sb,
  winnerPairId: sa > sb ? a : b,
  status: "finished",
  ...extra,
});

describe("roundRobin", () => {
  it("todos jogam contra todos uma vez, com descanso em grupo ímpar", () => {
    const rounds = roundRobin(["A1", "A2", "A3", "A4", "A5"]);
    expect(rounds).toHaveLength(5);
    const games = rounds.flatMap((r) => r.games.map(([x, y]) => [x, y].sort().join("-")));
    expect(new Set(games).size).toBe(10);
    expect(rounds.every((r) => r.resting !== null && r.games.length === 2)).toBe(true);
  });

  it("grupo par não tem descanso", () => {
    const rounds = roundRobin([1, 2, 3, 4]);
    expect(rounds).toHaveLength(3);
    expect(rounds.every((r) => r.resting === null && r.games.length === 2)).toBe(true);
  });
});

describe("computeGroupStandings", () => {
  const pairs = [pair("a"), pair("b"), pair("c")];

  it("ordena por vitórias e saldo", () => {
    const rows = computeGroupStandings(pairs, [match("a", "b", 18, 10), match("b", "c", 18, 16), match("a", "c", 18, 12)]);
    expect(rows.map((r) => r.pair.id)).toEqual(["a", "b", "c"]);
    expect(rows[0]).toMatchObject({ played: 2, wins: 2, losses: 0, pointsFor: 36, pointsAgainst: 22, balance: 14 });
  });

  it("ignora jogos não finalizados", () => {
    const rows = computeGroupStandings(pairs, [match("a", "b", 0, 0, { status: "scheduled", winnerPairId: null })]);
    expect(rows.every((r) => r.played === 0)).toBe(true);
  });

  it("aplica ajustes manuais e posição fixada pelo admin", () => {
    const rows = computeGroupStandings(
      pairs,
      [match("a", "b", 18, 10)],
      [{ pairId: "c", positionOverride: 1, winsAdjust: 0, lossesAdjust: 0, pointsForAdjust: 0, pointsAgainstAdjust: 0, note: "W.O." }],
    );
    expect(rows.map((r) => r.pair.id)).toEqual(["c", "a", "b"]);
    expect(rows[0].note).toBe("W.O.");
  });
});

describe("bracket", () => {
  it("ordem de cabeças de chave para 8", () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it("cruza 2 grupos como A1xB4, B2xA3, B1xA4, A2xB3", () => {
    const q = ["A", "B"].flatMap((g, gi) => [1, 2, 3, 4].map((pos) => ({ item: `${g}${pos}`, position: pos, groupIndex: gi })));
    expect(seedFirstRound(q, 8)).toEqual([
      ["A1", "B4"],
      ["B2", "A3"],
      ["B1", "A4"],
      ["A2", "B3"],
    ]);
  });

  it("planeja quartas, semis, final e 3º lugar com ligações", () => {
    const plan = planBracket(8, true);
    expect(plan).toHaveLength(8);
    const q3 = plan.find((p) => p.key === "quarterfinal-2")!;
    expect(q3.next).toEqual({ key: "semifinal-1", side: "a" });
    const s2 = plan.find((p) => p.key === "semifinal-1")!;
    expect(s2.loserNext).toEqual({ key: "third_place-0", side: "b" });
  });
});

describe("computePlacements", () => {
  it("define campeã, vice, 3º, 4º e eliminadas", () => {
    const ps = ["a", "b", "c", "d", "e"].map((id) => pair(id));
    const ko = (phase: MatchResult["phase"], a: string, b: string, sa: number, sb: number) =>
      match(a, b, sa, sb, { phase, groupId: null });
    const ms = [
      ko("semifinal", "a", "d", 18, 10),
      ko("semifinal", "b", "c", 18, 12),
      ko("third_place", "c", "d", 18, 15),
      ko("final", "a", "b", 21, 19),
    ];
    const rank = new Map(ps.map((p, i) => [p.id, { position: i + 1, wins: 0, balance: 0 }]));
    const result = computePlacements(ps, ms, rank);
    expect(result.map((r) => [r.pair.id, r.label])).toEqual([
      ["a", "Campeã"],
      ["b", "Vice-campeã"],
      ["c", "3º lugar"],
      ["d", "4º lugar"],
      ["e", "Eliminada na fase de grupos"],
    ]);
  });
});

import { detectImageMime, initials } from "../image";

describe("image", () => {
  it("detecta formato pelos bytes", () => {
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectImageMime(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(detectImageMime(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });

  it("gera iniciais", () => {
    expect(initials("Ana Paula Souza")).toBe("AS");
    expect(initials("Léo")).toBe("L");
  });
});

describe("pagamento do Mercado Pago", () => {
  const facts = (mpStatus: string, paidCents = 12000) => ({ mpStatus, paidCents, expectedCents: 12000 });

  it("aprovado com o valor certo confirma o pagamento", () => {
    expect(registrationStatusFor(facts("approved"), "pending")).toBe("paid");
  });
  it("aprovado com valor menor continua aguardando", () => {
    expect(registrationStatusFor(facts("approved", 100), "pending")).toBe("pending");
  });
  it("reembolso e estorno marcam como devolvido", () => {
    expect(registrationStatusFor(facts("refunded"), "paid")).toBe("refunded");
    expect(registrationStatusFor(facts("charged_back"), "paid")).toBe("refunded");
  });
  it("em disputa continua pago (o dinheiro ainda está retido)", () => {
    expect(registrationStatusFor(facts("in_mediation"), "paid")).toBe("paid");
  });
  it("pendente, em análise e recusado deixam aguardando", () => {
    for (const s of ["pending", "in_process", "rejected", "cancelled", "authorized"]) {
      expect(registrationStatusFor(facts(s), "pending")).toBe("pending");
    }
  });
  it("status desconhecido não muda nada", () => {
    expect(registrationStatusFor(facts("novo_status"), "paid")).toBe("paid");
  });
  it("traduz status e detalhe", () => {
    expect(mpStatusLabel("charged_back")).toBe("Estornado (chargeback)");
    expect(mpDetailLabel("cc_rejected_insufficient_amount")).toContain("insuficiente");
    expect(mpDetailLabel("algo_novo")).toBe("algo novo");
  });
});
