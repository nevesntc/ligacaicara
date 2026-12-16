import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Integração com Postgres real: sorteio de grupos, mata-mata com BYE,
 * simulação isolada do torneio oficial e regra "só pago joga".
 * Roda só com TEST_DATABASE_URL (no CI é um Postgres descartável, já migrado).
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("competição e simulação (integração)", async () => {
  process.env.DATABASE_URL = url;
  const { db } = await import("@/lib/db/client");
  const schema = await import("@/lib/db/schema");
  const { eq, inArray, like } = await import("drizzle-orm");
  const competition = await import("../competition");
  const simulation = await import("../simulation");
  const catalog = await import("../catalog");
  const registrationsSvc = await import("../registrations");
  const { loadCategoryBoard } = await import("../board");
  const { seededRng } = await import("@/lib/domain/draw");
  const { DomainError } = await import("../errors");

  const tag = `int${Date.now()}`;
  let tournamentId = "";
  let realId = "";
  let simId = "";
  const userIds: string[] = [];

  async function makeUsers(n: number): Promise<string[]> {
    const rows = await db()
      .insert(schema.users)
      .values(
        Array.from({ length: n }, (_, i) => ({
          name: `Atleta${userIds.length + i} ${tag}`,
          email: `${tag}-${userIds.length + i}@teste.local`,
          passwordHash: "x",
          lgpdConsentAt: new Date(),
          lgpdConsentVersion: "teste",
        })),
      )
      .returning({ id: schema.users.id });
    userIds.push(...rows.map((r) => r.id));
    return rows.map((r) => r.id);
  }

  async function simPairs(n: number) {
    const ids = await makeUsers(n * 2);
    for (let i = 0; i < n; i++) await simulation.createSimulationPair(simId, ids[2 * i], ids[2 * i + 1], null);
  }

  async function finishAll(categoryId: string, phase: "group" | "knockout") {
    const board = (await loadCategoryBoard(categoryId))!;
    const list = board.matches.filter((m) => (phase === "group" ? m.phase === "group" : m.phase !== "group") && m.status !== "finished" && m.pairAId && m.pairBId);
    for (const m of list) {
      await competition.updateMatch(m.id, {
        pairAId: m.pairAId,
        pairBId: m.pairBId,
        scoreA: 18,
        scoreB: 10 + (m.number % 7),
        winner: "auto",
        status: "finished",
        scheduledTime: null,
        court: null,
      });
    }
  }

  beforeAll(async () => {
    const [t] = await db()
      .insert(schema.tournaments)
      .values({ name: `Teste ${tag}`, slug: tag, location: "Praia", city: "Cidade", startsOn: "2030-01-01", endsOn: "2030-01-02" })
      .returning();
    tournamentId = t.id;
    const [c] = await db()
      .insert(schema.categories)
      .values({ tournamentId, name: "Misto", slug: `misto-${tag}`, day: "2030-01-01", priceCents: 10000 })
      .returning();
    realId = c.id;
  });

  afterAll(async () => {
    if (tournamentId) await db().delete(schema.tournaments).where(eq(schema.tournaments.id, tournamentId));
    await db().delete(schema.users).where(like(schema.users.email, `${tag}-%`));
  });

  it("cria a simulação uma vez só e ela fica fora do catálogo público", async () => {
    simId = await simulation.ensureSimulation(realId);
    expect(await simulation.ensureSimulation(realId)).toBe(simId);
    const sim = await simulation.getSimulationOf(realId);
    expect(sim?.registrationOpen).toBe(false);

    const listed = await catalog.listCategories(tournamentId);
    expect(listed.map((c) => c.id)).toEqual([realId]);
    expect(await catalog.getCategoryBySlug(sim!.slug)).toBeNull();
    expect((await catalog.listActiveCategoriesWithEvent()).some((c) => c.id === simId)).toBe(false);

    const [u] = await makeUsers(1);
    await expect(registrationsSvc.createRegistration(u, simId, { userId: null, name: null })).rejects.toBeInstanceOf(DomainError);
  });

  it("simulação aceita qualquer atleta cadastrado, sem inscrição, mas não repete atleta", async () => {
    const [a, b, c] = await makeUsers(3);
    await simulation.createSimulationPair(simId, a, b, null);
    await expect(simulation.createSimulationPair(simId, a, c, null)).rejects.toThrow(/já está/);
    await expect(simulation.createSimulationPair(simId, c, c, null)).rejects.toThrow(/diferentes/);
    const candidates = await simulation.listSimulationCandidates(simId);
    expect(candidates.some((x) => x.id === a)).toBe(false);
    expect(candidates.some((x) => x.id === c)).toBe(true);
    const [{ n }] = await db()
      .select({ n: schema.registrations.id })
      .from(schema.registrations)
      .where(inArray(schema.registrations.userId, [a, b]))
      .then((r) => [{ n: r.length }]);
    expect(n).toBe(0);
    const board = (await loadCategoryBoard(simId))!;
    expect(board.players.get(board.pairs[0].id)?.map((p) => p.name)).toHaveLength(2);
  });

  it("sorteia 7 duplas em 2 grupos (4 e 3), seeds e todos contra todos", async () => {
    await simPairs(6); // total 7
    const message = await competition.drawGroupStage(simId, 2, seededRng(11));
    expect(message).toContain("2 grupo(s) A (4), B (3) e 9 jogos");
    const board = (await loadCategoryBoard(simId))!;
    expect(board.groups.map((g) => g.name)).toEqual(["A", "B"]);
    expect(board.pairs.every((p) => p.groupId)).toBe(true);
    expect(board.pairs.map((p) => p.seed).sort()).toEqual(["A1", "A2", "A3", "A4", "B1", "B2", "B3"]);
    expect(board.matches.filter((m) => m.phase === "group")).toHaveLength(9);
    expect(board.matches.map((m) => m.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("sortear de novo apaga e refaz tudo, com resultado diferente", async () => {
    const before = (await loadCategoryBoard(simId))!.pairs.map((p) => `${p.id}:${p.seed}`).sort();
    await competition.drawGroupStage(simId, 2, seededRng(99));
    const after = (await loadCategoryBoard(simId))!;
    expect(after.groups).toHaveLength(2);
    expect(after.matches).toHaveLength(9);
    expect(after.pairs.map((p) => `${p.id}:${p.seed}`).sort()).not.toEqual(before);
  });

  it("mata-mata pelos grupos: cria com origens e preenche sozinho quando os grupos acabam", async () => {
    let message = await competition.generateKnockoutFromGroups(simId, 2, true);
    expect(message).toContain("Mata-mata de 4 criado com 4 classificados");
    let board = (await loadCategoryBoard(simId))!;
    const semis = board.matches.filter((m) => m.phase === "semifinal").sort((a, b) => a.slot! - b.slot!);
    expect(semis.map((m) => [m.sourceA, m.sourceB])).toEqual([
      ["1º A", "2º B"],
      ["1º B", "2º A"],
    ]);
    expect(board.matches.some((m) => m.phase === "third_place")).toBe(true);

    await finishAll(simId, "group");
    message = await competition.generateKnockoutFromGroups(simId, 2, true);
    expect(message).toContain("já preenchido");
    board = (await loadCategoryBoard(simId))!;
    const rank = new Map(board.standings.flatMap((s) => s.rows.map((r) => [`${r.position}º ${s.group.name}`, r.pair.id])));
    const filled = board.matches.filter((m) => m.phase === "semifinal").sort((a, b) => a.slot! - b.slot!);
    expect(filled.map((m) => [m.pairAId, m.pairBId])).toEqual([
      [rank.get("1º A"), rank.get("2º B")],
      [rank.get("1º B"), rank.get("2º A")],
    ]);

    // Mata-mata até o fim: campeã, vice e 3º lugar definidos.
    await finishAll(simId, "knockout");
    await finishAll(simId, "knockout");
    board = (await loadCategoryBoard(simId))!;
    expect(board.podium.first).not.toBeNull();
    expect(board.podium.third).not.toBeNull();
  });

  it("chave direta com 7 duplas: chave de 8, BYE avança e não conta vitória", async () => {
    const message = await competition.drawKnockoutOnly(simId, true, seededRng(5));
    expect(message).toBe("Chave de 8 sorteada com 7 duplas (1 BYE).");
    const board = (await loadCategoryBoard(simId))!;
    expect(board.groups).toHaveLength(0);
    expect(board.pairs.every((p) => p.seed === null && p.groupId === null)).toBe(true);
    expect(board.matches.some((m) => m.phase === "group")).toBe(false);
    const quarters = board.matches.filter((m) => m.phase === "quarterfinal");
    expect(quarters).toHaveLength(4);
    const byes = quarters.filter((m) => m.sourceA === "BYE" || m.sourceB === "BYE");
    expect(byes).toHaveLength(1);
    const bye = byes[0];
    expect(bye.status).toBe("finished");
    const advanced = bye.winnerPairId!;
    const next = board.matches.find((m) => m.id === bye.nextMatchId)!;
    expect(bye.nextMatchSide === "a" ? next.pairAId : next.pairBId).toBe(advanced);
    expect(board.record.get(advanced)).toEqual({ wins: 0, losses: 0 });
    // Todas as 7 duplas estão na 1ª rodada, cada uma uma vez.
    const placed = quarters.flatMap((m) => [m.pairAId, m.pairBId]).filter(Boolean);
    expect(new Set(placed).size).toBe(7);
    expect(board.matches.map((m) => m.number).sort((a, b) => a - b)).toEqual(board.matches.map((_, i) => i + 1));
  });

  it("chave direta com 3 duplas não tem disputa de 3º (só 1 semi de verdade)", async () => {
    await simulation.resetSimulation(simId);
    await simPairs(3);
    await competition.drawKnockoutOnly(simId, true, seededRng(2));
    const board = (await loadCategoryBoard(simId))!;
    expect(board.matches.some((m) => m.phase === "third_place")).toBe(false);
    expect(board.matches.filter((m) => m.phase === "semifinal")).toHaveLength(2);
    const final = board.matches.find((m) => m.phase === "final")!;
    expect([final.pairAId, final.pairBId].filter(Boolean)).toHaveLength(1);
  });

  it("torneio oficial: só inscrição paga forma dupla e entra no sorteio", async () => {
    const [p1, p2, p3, p4] = await makeUsers(4);
    await registrationsSvc.enrollAthleteByAdmin(p1, realId, true);
    await registrationsSvc.enrollAthleteByAdmin(p2, realId, false);
    const regs = await db().select().from(schema.registrations).where(eq(schema.registrations.categoryId, realId));
    const r1 = regs.find((r) => r.userId === p1)!;
    const r2 = regs.find((r) => r.userId === p2)!;
    expect(r1).toMatchObject({ status: "paid", paidManually: true });
    expect(r2.status).toBe("pending");

    await expect(competition.createPair({ categoryId: realId, player1RegistrationId: r1.id, player2RegistrationId: r2.id, name: null, seed: null })).rejects.toThrow(
      /paga/,
    );
    // Admin dá baixa de quem pagou por fora: agora pode.
    expect(await registrationsSvc.enrollAthleteByAdmin(p2, realId, true)).toContain("pago(a) por fora");
    await competition.createPair({ categoryId: realId, player1RegistrationId: r1.id, player2RegistrationId: r2.id, name: null, seed: null });

    // Dupla antiga com atleta não pago bloqueia o sorteio oficial.
    await registrationsSvc.enrollAthleteByAdmin(p3, realId, true);
    await registrationsSvc.enrollAthleteByAdmin(p4, realId, false);
    const regs2 = await db().select().from(schema.registrations).where(eq(schema.registrations.categoryId, realId));
    await db()
      .insert(schema.pairs)
      .values({
        categoryId: realId,
        name: "Legado",
        player1RegistrationId: regs2.find((r) => r.userId === p3)!.id,
        player2RegistrationId: regs2.find((r) => r.userId === p4)!.id,
      });
    await expect(competition.drawGroupStage(realId, 1)).rejects.toThrow(/Sem pagamento: Legado/);
    await registrationsSvc.enrollAthleteByAdmin(p4, realId, true);
    expect(await competition.drawGroupStage(realId, 1, seededRng(1))).toContain("1 grupo(s)");
  });

  it("copiar duplas oficiais e zerar a simulação não mexem no torneio oficial", async () => {
    await simulation.resetSimulation(simId);
    const message = await simulation.copyRealPairsToSimulation(simId);
    expect(message).toBe("2 dupla(s) copiada(s) da categoria oficial.");
    expect(await simulation.copyRealPairsToSimulation(simId)).toBe("Nenhuma dupla nova para copiar.");
    const sim = (await loadCategoryBoard(simId))!;
    expect(sim.pairs.every((p) => p.player1UserId && p.player2UserId && !p.player1RegistrationId)).toBe(true);

    await competition.drawGroupStage(simId, 1, seededRng(3));
    await simulation.resetSimulation(simId);
    const real = (await loadCategoryBoard(realId))!;
    expect(real.pairs).toHaveLength(2);
    expect(real.groups).toHaveLength(1);
    expect(real.matches).toHaveLength(1);
    expect((await loadCategoryBoard(simId))!.pairs).toHaveLength(0);
  });

  it("excluir a categoria oficial leva a simulação junto", async () => {
    await db().delete(schema.categories).where(eq(schema.categories.id, realId));
    expect(await loadCategoryBoard(simId)).toBeNull();
  });
});
