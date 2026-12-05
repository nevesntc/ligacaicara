import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, max, ne, or } from "drizzle-orm";
import { db, type DbExecutor } from "@/lib/db/client";
import {
  groups,
  matches,
  pairs,
  registrations,
  standingAdjustments,
  users,
  type Match,
  type MatchStatus,
} from "@/lib/db/schema";
import { planBracket, seedFirstRound, type BracketSize } from "@/lib/domain/bracket";
import { photoUrl } from "@/lib/domain/image";
import { roundRobin } from "@/lib/domain/round-robin";
import { loadCategoryBoard } from "./board";
import { DomainError } from "./errors";

/* ─── Duplas ───────────────────────────────────────────────────── */

/** Inscrições pagas da categoria que ainda não estão em nenhuma dupla. */
export async function listUnpairedRegistrations(categoryId: string) {
  const paired = db()
    .select({ id: pairs.player1RegistrationId })
    .from(pairs)
    .where(and(eq(pairs.categoryId, categoryId), isNotNull(pairs.player1RegistrationId)))
    .union(
      db()
        .select({ id: pairs.player2RegistrationId })
        .from(pairs)
        .where(and(eq(pairs.categoryId, categoryId), isNotNull(pairs.player2RegistrationId))),
    );
  const pairedIds = (await paired).map((r) => r.id).filter((id): id is string => !!id);

  const rows = await db()
    .select({
      id: registrations.id,
      userId: users.id,
      name: users.name,
      photoUpdatedAt: users.photoUpdatedAt,
      partnerUserId: registrations.partnerUserId,
      partnerName: registrations.partnerName,
      confirmedAt: registrations.confirmedAt,
      status: registrations.status,
    })
    .from(registrations)
    .innerJoin(users, eq(users.id, registrations.userId))
    .where(and(eq(registrations.categoryId, categoryId), inArray(registrations.status, ["paid", "pending"])))
    .orderBy(desc(registrations.status), asc(users.name));
  return rows
    .filter((r) => !pairedIds.includes(r.id))
    .map(({ photoUpdatedAt, ...r }) => ({ ...r, photoUrl: photoUrl(r.userId, photoUpdatedAt) }));
}

export type UnpairedRegistration = Awaited<ReturnType<typeof listUnpairedRegistrations>>[number];

/** Duplas sugeridas: quando um atleta pago indicou outro atleta cadastrado que também pagou na categoria. */
export function suggestPairs(unpaired: UnpairedRegistration[]): [UnpairedRegistration, UnpairedRegistration][] {
  const used = new Set<string>();
  const result: [UnpairedRegistration, UnpairedRegistration][] = [];
  for (const reg of unpaired) {
    if (used.has(reg.id) || !reg.partnerUserId) continue;
    const partner = unpaired.find((o) => o.userId === reg.partnerUserId && !used.has(o.id) && o.id !== reg.id);
    if (!partner) continue;
    used.add(reg.id).add(partner.id);
    result.push([reg, partner]);
  }
  return result;
}

export interface PairInput {
  categoryId: string;
  player1RegistrationId: string | null;
  player2RegistrationId: string | null;
  name: string | null;
  seed: string | null;
}

export async function createPair(input: PairInput): Promise<void> {
  const regIds = [input.player1RegistrationId, input.player2RegistrationId].filter((id): id is string => !!id);
  if (new Set(regIds).size !== regIds.length) throw new DomainError("Escolha dois atletas diferentes.");

  let names: string[] = [];
  if (regIds.length) {
    const regs = await db()
      .select({ id: registrations.id, status: registrations.status, categoryId: registrations.categoryId, name: users.name })
      .from(registrations)
      .innerJoin(users, eq(users.id, registrations.userId))
      .where(inArray(registrations.id, regIds));
    if (regs.length !== regIds.length) throw new DomainError("Inscrição não encontrada.");
    if (regs.some((r) => r.categoryId !== input.categoryId)) throw new DomainError("Atleta inscrito em outra categoria.");
    if (regs.some((r) => r.status !== "paid" && r.status !== "pending")) throw new DomainError("Inscrição cancelada ou reembolsada não pode formar dupla.");
    const taken = await db()
      .select({ id: pairs.id })
      .from(pairs)
      .where(or(inArray(pairs.player1RegistrationId, regIds), inArray(pairs.player2RegistrationId, regIds)))
      .limit(1);
    if (taken.length) throw new DomainError("Um dos atletas já está em outra dupla.");
    names = regIds.map((id) => firstName(regs.find((r) => r.id === id)!.name));
  }

  const name = input.name?.trim() || names.join(" e ");
  if (!name) throw new DomainError("Informe os atletas ou o nome da dupla.");

  await db().transaction(async (tx) => {
    await tx.insert(pairs).values({
      categoryId: input.categoryId,
      name,
      seed: input.seed?.trim().toUpperCase() || null,
      player1RegistrationId: input.player1RegistrationId,
      player2RegistrationId: input.player2RegistrationId,
    });
    // Montar a dupla é a conferência do admin: as inscrições pagas passam a "Confirmado".
    if (regIds.length) {
      await tx
        .update(registrations)
        .set({ confirmedAt: new Date() })
        .where(and(inArray(registrations.id, regIds), eq(registrations.status, "paid"), isNull(registrations.confirmedAt)));
    }
  });
}

/** Coloca um atleta na vaga livre de uma dupla (ex.: substituto de quem cancelou). */
export async function assignPairPlayer(pairId: string, registrationId: string): Promise<string> {
  const [pair] = await db().select().from(pairs).where(eq(pairs.id, pairId)).limit(1);
  if (!pair) throw new DomainError("Dupla não encontrada.");
  const slot = !pair.player1RegistrationId ? "player1RegistrationId" : !pair.player2RegistrationId ? "player2RegistrationId" : null;
  if (!slot) throw new DomainError("Esta dupla já tem dois atletas.");
  const [reg] = await db()
    .select({ status: registrations.status, categoryId: registrations.categoryId, name: users.name })
    .from(registrations)
    .innerJoin(users, eq(users.id, registrations.userId))
    .where(eq(registrations.id, registrationId))
    .limit(1);
  if (!reg || reg.categoryId !== pair.categoryId) throw new DomainError("Atleta não inscrito nesta categoria.");
  if (reg.status !== "paid" && reg.status !== "pending") throw new DomainError("Inscrição cancelada ou reembolsada não pode entrar em dupla.");
  const [taken] = await db()
    .select({ id: pairs.id })
    .from(pairs)
    .where(or(eq(pairs.player1RegistrationId, registrationId), eq(pairs.player2RegistrationId, registrationId)))
    .limit(1);
  if (taken) throw new DomainError("Este atleta já está em outra dupla.");
  await db().update(pairs).set({ [slot]: registrationId }).where(eq(pairs.id, pairId));
  if (reg.status === "paid") {
    await db().update(registrations).set({ confirmedAt: new Date() }).where(and(eq(registrations.id, registrationId), isNull(registrations.confirmedAt)));
  }
  return `${reg.name} entrou na dupla. Ajuste o nome da dupla se quiser.`;
}

function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] ?? full;
}

export async function updatePair(
  pairId: string,
  data: { name: string; seed: string | null; groupId: string | null; finalPositionOverride: number | null; finalLabelOverride: string | null },
): Promise<void> {
  if (!data.name.trim()) throw new DomainError("O nome da dupla é obrigatório.");
  await db()
    .update(pairs)
    .set({
      name: data.name.trim(),
      seed: data.seed?.trim().toUpperCase() || null,
      groupId: data.groupId,
      finalPositionOverride: data.finalPositionOverride,
      finalLabelOverride: data.finalLabelOverride?.trim() || null,
    })
    .where(eq(pairs.id, pairId));
}

export async function deletePair(pairId: string): Promise<void> {
  await db().delete(pairs).where(eq(pairs.id, pairId));
}

/* ─── Grupos ───────────────────────────────────────────────────── */

export async function createGroup(categoryId: string, name: string): Promise<void> {
  const clean = name.trim().toUpperCase();
  if (!clean) throw new DomainError("Informe o nome do grupo.");
  const existing = await db().select({ name: groups.name }).from(groups).where(eq(groups.categoryId, categoryId));
  if (existing.some((g) => g.name === clean)) throw new DomainError(`O grupo ${clean} já existe.`);
  await db().insert(groups).values({ categoryId, name: clean, sortOrder: existing.length });
}

export async function deleteGroup(groupId: string): Promise<void> {
  await db().delete(groups).where(eq(groups.id, groupId));
}

/**
 * Sorteia duplas sem grupo entre os grupos existentes (em sequência A, B, A, B...)
 * e numera as seeds (A1, A2...). Duplas já em grupos são mantidas.
 */
export async function distributePairsIntoGroups(categoryId: string): Promise<void> {
  const board = await loadCategoryBoard(categoryId);
  if (!board) throw new DomainError("Categoria não encontrada.");
  if (board.groups.length === 0) throw new DomainError("Crie os grupos antes de distribuir as duplas.");

  await db().transaction(async (tx) => {
    const free = board.pairs.filter((p) => !p.groupId);
    const sizes = new Map(board.groups.map((g) => [g.id, board.pairs.filter((p) => p.groupId === g.id).length]));
    for (const pair of free) {
      const target = [...board.groups].sort((a, b) => sizes.get(a.id)! - sizes.get(b.id)! || a.sortOrder - b.sortOrder)[0];
      sizes.set(target.id, sizes.get(target.id)! + 1);
      await tx.update(pairs).set({ groupId: target.id }).where(eq(pairs.id, pair.id));
    }
    await renumberSeeds(tx, categoryId);
  });
}

async function renumberSeeds(tx: DbExecutor, categoryId: string): Promise<void> {
  const gs = await tx.select().from(groups).where(eq(groups.categoryId, categoryId)).orderBy(asc(groups.sortOrder));
  for (const g of gs) {
    const members = await tx.select().from(pairs).where(eq(pairs.groupId, g.id)).orderBy(asc(pairs.seed), asc(pairs.createdAt));
    for (const [i, p] of members.entries()) {
      await tx.update(pairs).set({ seed: `${g.name}${i + 1}` }).where(eq(pairs.id, p.id));
    }
  }
}

/** Recria todos os jogos da fase de grupos (todos contra todos). */
export async function generateGroupMatches(categoryId: string): Promise<void> {
  const board = await loadCategoryBoard(categoryId);
  if (!board) throw new DomainError("Categoria não encontrada.");
  if (board.groups.length === 0) throw new DomainError("Nenhum grupo criado.");

  const schedule = board.groups.map((g) =>
    roundRobin(board.pairs.filter((p) => p.groupId === g.id).sort((a, b) => (a.seed ?? "").localeCompare(b.seed ?? "", "pt-BR", { numeric: true }))),
  );
  const maxRounds = Math.max(0, ...schedule.map((s) => s.length));
  const maxGames = Math.max(0, ...schedule.flatMap((s) => s.map((r) => r.games.length)));
  if (maxRounds === 0) throw new DomainError("Cada grupo precisa de pelo menos 2 duplas.");

  await db().transaction(async (tx) => {
    await tx.delete(matches).where(and(eq(matches.categoryId, categoryId), eq(matches.phase, "group")));

    // Intercala os grupos por rodada (J1 grupo A, J2 grupo B...), como numa grade de quadra.
    const rows: (typeof matches.$inferInsert)[] = [];
    let number = 1;
    for (let r = 0; r < maxRounds; r++) {
      for (let gi = 0; gi < maxGames; gi++) {
        board.groups.forEach((group, groupIndex) => {
          const game = schedule[groupIndex][r]?.games[gi];
          if (!game) return;
          rows.push({
            categoryId,
            number: number++,
            phase: "group",
            groupId: group.id,
            round: r + 1,
            pairAId: game[0].id,
            pairBId: game[1].id,
          });
        });
      }
    }
    await shiftKnockoutNumbers(tx, categoryId, rows.length);
    if (rows.length) await tx.insert(matches).values(rows);
  });
}

/** Mantém o mata-mata numerado depois da fase de grupos. */
async function shiftKnockoutNumbers(tx: DbExecutor, categoryId: string, groupCount: number): Promise<void> {
  const ko = await tx
    .select({ id: matches.id })
    .from(matches)
    .where(and(eq(matches.categoryId, categoryId), ne(matches.phase, "group")))
    .orderBy(asc(matches.number));
  // Dois passos para não violar a unicidade (categoria, número) durante a troca.
  for (const [i, m] of ko.entries()) await tx.update(matches).set({ number: 100_000 + i }).where(eq(matches.id, m.id));
  for (const [i, m] of ko.entries()) await tx.update(matches).set({ number: groupCount + i + 1 }).where(eq(matches.id, m.id));
}

/* ─── Mata-mata ────────────────────────────────────────────────── */

export async function generateBracket(categoryId: string, size: BracketSize, withThirdPlace: boolean): Promise<void> {
  const plan = planBracket(size, withThirdPlace);
  const order = (phase: string) => ["round_of_16", "quarterfinal", "semifinal", "third_place", "final"].indexOf(phase);
  const sorted = [...plan].sort((a, b) => order(a.phase) - order(b.phase) || a.slot - b.slot);

  await db().transaction(async (tx) => {
    await tx.delete(matches).where(and(eq(matches.categoryId, categoryId), ne(matches.phase, "group")));
    const [{ last }] = await tx.select({ last: max(matches.number) }).from(matches).where(eq(matches.categoryId, categoryId));
    let number = (last ?? 0) + 1;
    const numberByKey = new Map(sorted.map((p) => [p.key, number++]));

    const inserted = await tx
      .insert(matches)
      .values(
        sorted.map((p) => {
          const feeders = plan.filter((f) => f.next?.key === p.key || f.loserNext?.key === p.key);
          const sourceFor = (side: "a" | "b") => {
            const f = feeders.find((x) => (x.next?.key === p.key ? x.next.side : x.loserNext?.side) === side);
            if (!f) return null;
            return `${f.loserNext?.key === p.key ? "Perdedor" : "Vencedor"} J${numberByKey.get(f.key)}`;
          };
          return {
            categoryId,
            number: numberByKey.get(p.key)!,
            phase: p.phase,
            slot: p.slot,
            sourceA: sourceFor("a"),
            sourceB: sourceFor("b"),
          };
        }),
      )
      .returning({ id: matches.id, number: matches.number });

    const idByKey = new Map(sorted.map((p) => [p.key, inserted.find((i) => i.number === numberByKey.get(p.key))!.id]));
    for (const p of plan) {
      if (!p.next && !p.loserNext) continue;
      await tx
        .update(matches)
        .set({
          nextMatchId: p.next ? idByKey.get(p.next.key) : null,
          nextMatchSide: p.next?.side ?? null,
          loserNextMatchId: p.loserNext ? idByKey.get(p.loserNext.key) : null,
          loserNextMatchSide: p.loserNext?.side ?? null,
        })
        .where(eq(matches.id, idByKey.get(p.key)!));
    }
  });
}

/** Coloca os classificados de cada grupo na 1ª rodada do mata-mata (A1xB4, B2xA3...). */
export async function fillBracketFromGroups(categoryId: string): Promise<void> {
  const board = await loadCategoryBoard(categoryId);
  if (!board) throw new DomainError("Categoria não encontrada.");
  const firstPhase = (["round_of_16", "quarterfinal", "semifinal", "final"] as const).find((ph) =>
    board.matches.some((m) => m.phase === ph),
  );
  if (!firstPhase) throw new DomainError("Gere o chaveamento antes.");
  const firstRound = board.matches.filter((m) => m.phase === firstPhase).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
  const size = (firstRound.length * 2) as BracketSize;

  const qualified = board.standings.flatMap((g, groupIndex) =>
    g.rows.map((row) => ({ item: row.pair.id, position: row.position, groupIndex, label: `${row.position}º ${g.group.name}` })),
  );
  const games = seedFirstRound(qualified, size);
  const labelOf = (id: string | null) => qualified.find((q) => q.item === id)?.label ?? null;

  await db().transaction(async (tx) => {
    for (const [i, [a, b]] of games.entries()) {
      await tx
        .update(matches)
        .set({ pairAId: a, pairBId: b, sourceA: labelOf(a), sourceB: labelOf(b), scoreA: null, scoreB: null, winnerPairId: null, status: "scheduled" })
        .where(eq(matches.id, firstRound[i].id));
    }
  });
}

/* ─── Jogos ────────────────────────────────────────────────────── */

export interface MatchUpdate {
  pairAId: string | null;
  pairBId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  /** "auto" decide pelo placar; "a"/"b" força o vencedor (ex.: W.O.). */
  winner: "auto" | "a" | "b" | "none";
  status: MatchStatus;
  scheduledTime: string | null;
  court: string | null;
}

export async function updateMatch(matchId: string, input: MatchUpdate): Promise<void> {
  if (input.pairAId && input.pairAId === input.pairBId) throw new DomainError("Uma dupla não pode jogar contra ela mesma.");

  await db().transaction(async (tx) => {
    const [current] = await tx.select().from(matches).where(eq(matches.id, matchId)).limit(1);
    if (!current) throw new DomainError("Jogo não encontrado.");

    const winnerPairId = resolveWinner(input);
    const status: MatchStatus = winnerPairId ? "finished" : input.status === "finished" ? "live" : input.status;
    if (input.status === "finished" && !winnerPairId) {
      throw new DomainError("Para finalizar, informe um placar sem empate ou escolha o vencedor.");
    }

    const updated: Match = {
      ...current,
      pairAId: input.pairAId,
      pairBId: input.pairBId,
      scoreA: input.scoreA,
      scoreB: input.scoreB,
      winnerPairId,
      status,
      scheduledTime: input.scheduledTime?.trim() || null,
      court: input.court?.trim() || null,
    };
    await tx
      .update(matches)
      .set({
        pairAId: updated.pairAId,
        pairBId: updated.pairBId,
        scoreA: updated.scoreA,
        scoreB: updated.scoreB,
        winnerPairId: updated.winnerPairId,
        status: updated.status,
        scheduledTime: updated.scheduledTime,
        court: updated.court,
      })
      .where(eq(matches.id, matchId));

    await propagate(tx, current, updated);
  });
}

function resolveWinner(input: MatchUpdate): string | null {
  if (!input.pairAId || !input.pairBId || input.winner === "none") return null;
  if (input.winner === "a") return input.pairAId;
  if (input.winner === "b") return input.pairBId;
  if (input.status !== "finished" || input.scoreA === null || input.scoreB === null || input.scoreA === input.scoreB) return null;
  return input.scoreA > input.scoreB ? input.pairAId : input.pairBId;
}

/** Leva vencedor/perdedor para o próximo jogo do mata-mata (e desfaz se o resultado mudou). */
async function propagate(tx: DbExecutor, before: Match, after: Match): Promise<void> {
  const loser = (m: Match) => (m.winnerPairId ? (m.winnerPairId === m.pairAId ? m.pairBId : m.pairAId) : null);
  const moves: [string | null, "a" | "b" | null, string | null, string | null][] = [
    [after.nextMatchId, after.nextMatchSide, before.winnerPairId, after.winnerPairId],
    [after.loserNextMatchId, after.loserNextMatchSide, loser(before), loser(after)],
  ];
  for (const [targetId, side, oldPair, newPair] of moves) {
    if (!targetId || !side || oldPair === newPair) continue;
    const [target] = await tx.select().from(matches).where(eq(matches.id, targetId)).limit(1);
    if (!target) continue;
    const currentValue = side === "a" ? target.pairAId : target.pairBId;
    // Só sobrescreve se o slot estava vazio ou ainda era a dupla antiga (respeita edição manual).
    if (currentValue !== null && currentValue !== oldPair) continue;
    // Se o próximo jogo já tinha resultado com a dupla antiga, ele é zerado (e o efeito segue em cascata).
    const next: Match = {
      ...target,
      ...(side === "a" ? { pairAId: newPair } : { pairBId: newPair }),
      ...(target.winnerPairId ? { scoreA: null, scoreB: null, winnerPairId: null, status: "scheduled" as const } : {}),
    };
    await tx
      .update(matches)
      .set({ pairAId: next.pairAId, pairBId: next.pairBId, scoreA: next.scoreA, scoreB: next.scoreB, winnerPairId: next.winnerPairId, status: next.status })
      .where(eq(matches.id, targetId));
    if (target.winnerPairId) await propagate(tx, target, next);
  }
}

export async function createMatch(categoryId: string, phase: Match["phase"], groupId: string | null): Promise<void> {
  const [{ last }] = await db().select({ last: max(matches.number) }).from(matches).where(eq(matches.categoryId, categoryId));
  await db().insert(matches).values({ categoryId, number: (last ?? 0) + 1, phase, groupId: phase === "group" ? groupId : null });
}

export async function deleteMatch(matchId: string): Promise<void> {
  await db().delete(matches).where(eq(matches.id, matchId));
}

/* ─── Ajustes de classificação ─────────────────────────────────── */

export async function saveStandingAdjustment(
  pairId: string,
  data: { positionOverride: number | null; winsAdjust: number; lossesAdjust: number; pointsForAdjust: number; pointsAgainstAdjust: number; note: string | null },
): Promise<void> {
  const values = { ...data, note: data.note?.trim() || null };
  await db()
    .insert(standingAdjustments)
    .values({ pairId, ...values })
    .onConflictDoUpdate({ target: standingAdjustments.pairId, set: values });
}
