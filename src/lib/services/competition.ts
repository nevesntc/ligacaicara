import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, max, ne, or, sql } from "drizzle-orm";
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
import { planBracket, seedGroupQualifiers, type BracketSize } from "@/lib/domain/bracket";
import { drawGroups, drawKnockout, groupName, MAX_GROUPS, planGroupKnockout, scheduleGroupMatches, shuffle, type Rng } from "@/lib/domain/draw";
import { photoUrl } from "@/lib/domain/image";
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
    if (regs.some((r) => r.status !== "paid")) throw new DomainError("Só atletas com inscrição paga entram nas duplas do torneio. Marque como pago se a pessoa pagou por fora.");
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
  if (reg.status !== "paid") throw new DomainError("Só atletas com inscrição paga entram nas duplas do torneio. Marque como pago se a pessoa pagou por fora.");
  const [taken] = await db()
    .select({ id: pairs.id })
    .from(pairs)
    .where(or(eq(pairs.player1RegistrationId, registrationId), eq(pairs.player2RegistrationId, registrationId)))
    .limit(1);
  if (taken) throw new DomainError("Este atleta já está em outra dupla.");
  await db().update(pairs).set({ [slot]: registrationId }).where(eq(pairs.id, pairId));
  await db().update(registrations).set({ confirmedAt: new Date() }).where(and(eq(registrations.id, registrationId), isNull(registrations.confirmedAt)));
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

/**
 * No torneio oficial só joga quem pagou (Mercado Pago ou baixa manual do admin).
 * Antes de sortear, recusa duplas com atleta sem pagamento. Na simulação não há
 * inscrição, então nada é exigido.
 */
async function assertOnlyPaidPairs(categoryId: string): Promise<void> {
  const rows = await db()
    .select({ pair: pairs.name, status: registrations.status })
    .from(pairs)
    .innerJoin(registrations, or(eq(registrations.id, pairs.player1RegistrationId), eq(registrations.id, pairs.player2RegistrationId)))
    .where(eq(pairs.categoryId, categoryId));
  const unpaid = [...new Set(rows.filter((r) => r.status !== "paid").map((r) => r.pair))];
  if (unpaid.length) {
    throw new DomainError(`Só duplas com os dois atletas pagos entram no sorteio. Sem pagamento: ${unpaid.join(", ")}. Marque como pago (se pagou por fora) ou tire a dupla.`);
  }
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
 * Distribui as duplas sem grupo entre os grupos existentes, sempre no grupo
 * com menos duplas (em sorteio), e renumera as seeds (A1, A2...).
 * Duplas já em grupos são mantidas.
 */
export async function distributePairsIntoGroups(categoryId: string, rng: Rng = Math.random): Promise<void> {
  const board = await loadCategoryBoard(categoryId);
  if (!board) throw new DomainError("Categoria não encontrada.");
  if (board.groups.length === 0) throw new DomainError("Crie os grupos antes de distribuir as duplas.");

  await db().transaction(async (tx) => {
    const free = shuffle(
      board.pairs.filter((p) => !p.groupId),
      rng,
    );
    const sizes = new Map(board.groups.map((g) => [g.id, board.pairs.filter((p) => p.groupId === g.id).length]));
    for (const pair of free) {
      const target = [...board.groups].sort((a, b) => sizes.get(a.id)! - sizes.get(b.id)! || a.sortOrder - b.sortOrder)[0];
      sizes.set(target.id, sizes.get(target.id)! + 1);
      await tx.update(pairs).set({ groupId: target.id, seed: null }).where(eq(pairs.id, pair.id));
    }
    await renumberSeeds(tx, categoryId);
  });
}

async function renumberSeeds(tx: DbExecutor, categoryId: string): Promise<void> {
  const gs = await tx.select().from(groups).where(eq(groups.categoryId, categoryId)).orderBy(asc(groups.sortOrder));
  for (const g of gs) {
    // Quem já tinha seed mantém a ordem; quem acabou de entrar vai para o fim.
    const members = await tx.select().from(pairs).where(eq(pairs.groupId, g.id)).orderBy(sql`${pairs.seed} asc nulls last`, asc(pairs.createdAt));
    for (const [i, p] of members.entries()) {
      await tx.update(pairs).set({ seed: `${g.name}${i + 1}` }).where(eq(pairs.id, p.id));
    }
  }
}

/**
 * Sorteio completo da fase de grupos: apaga grupos e jogos atuais (inclusive o
 * mata-mata), cria os grupos A, B, C..., sorteia as duplas neles, numera as
 * seeds e gera os jogos (todos contra todos).
 */
export async function drawGroupStage(categoryId: string, groupCount: number, rng: Rng = Math.random): Promise<string> {
  await assertOnlyPaidPairs(categoryId);
  const pairRows = await db().select().from(pairs).where(eq(pairs.categoryId, categoryId)).orderBy(asc(pairs.createdAt));
  if (pairRows.length < 2) throw new DomainError("São necessárias pelo menos 2 duplas para o sorteio.");
  if (!Number.isInteger(groupCount) || groupCount < 1 || groupCount > MAX_GROUPS) throw new DomainError("Quantidade de grupos inválida.");
  if (groupCount > pairRows.length / 2) throw new DomainError(`Com ${pairRows.length} duplas dá para ter no máximo ${Math.floor(pairRows.length / 2)} grupo(s).`);

  const drawn = drawGroups(pairRows, groupCount, rng);
  const games = scheduleGroupMatches(drawn.map((members) => members.map((p) => p.id)));

  await db().transaction(async (tx) => {
    await tx.delete(matches).where(eq(matches.categoryId, categoryId));
    await tx.update(pairs).set({ groupId: null, seed: null }).where(eq(pairs.categoryId, categoryId));
    await tx.delete(groups).where(eq(groups.categoryId, categoryId));
    const created = await tx
      .insert(groups)
      .values(drawn.map((_, i) => ({ categoryId, name: groupName(i), sortOrder: i })))
      .returning({ id: groups.id, sortOrder: groups.sortOrder });
    const groupIds = drawn.map((_, i) => created.find((g) => g.sortOrder === i)!.id);
    for (const [gi, members] of drawn.entries()) {
      for (const [pi, pair] of members.entries()) {
        await tx.update(pairs).set({ groupId: groupIds[gi], seed: `${groupName(gi)}${pi + 1}` }).where(eq(pairs.id, pair.id));
      }
    }
    if (games.length) {
      await tx.insert(matches).values(
        games.map((g) => ({ categoryId, number: g.number, phase: "group" as const, groupId: groupIds[g.groupIndex], round: g.round, pairAId: g.a, pairBId: g.b })),
      );
    }
  });
  const sizes = drawn.map((g, i) => `${groupName(i)} (${g.length})`).join(", ");
  return `Sorteio feito: ${drawn.length} grupo(s) ${sizes} e ${games.length} jogos gerados.`;
}

/** Recria todos os jogos da fase de grupos (todos contra todos). */
export async function generateGroupMatches(categoryId: string): Promise<void> {
  const board = await loadCategoryBoard(categoryId);
  if (!board) throw new DomainError("Categoria não encontrada.");
  if (board.groups.length === 0) throw new DomainError("Nenhum grupo criado.");

  const games = scheduleGroupMatches(
    board.groups.map((g) =>
      board.pairs
        .filter((p) => p.groupId === g.id)
        .sort((a, b) => (a.seed ?? "").localeCompare(b.seed ?? "", "pt-BR", { numeric: true }))
        .map((p) => p.id),
    ),
  );
  if (games.length === 0) throw new DomainError("Cada grupo precisa de pelo menos 2 duplas.");

  await db().transaction(async (tx) => {
    await tx.delete(matches).where(and(eq(matches.categoryId, categoryId), eq(matches.phase, "group")));
    await shiftKnockoutNumbers(tx, categoryId, games.length);
    await tx.insert(matches).values(
      games.map((g) => ({
        categoryId,
        number: g.number,
        phase: "group" as const,
        groupId: board.groups[g.groupIndex].id,
        round: g.round,
        pairAId: g.a,
        pairBId: g.b,
      })),
    );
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

const KO_ORDER = ["round_of_16", "quarterfinal", "semifinal", "third_place", "final"];
const BYE = "BYE";

/**
 * Cria a estrutura do mata-mata (apaga a anterior). `firstRound` opcional dá o
 * texto de origem de cada lado da 1ª rodada ("1º A", "BYE"...).
 * Devolve os ids dos jogos da 1ª rodada na ordem da chave.
 */
async function createBracketStructure(
  tx: DbExecutor,
  categoryId: string,
  size: BracketSize,
  withThirdPlace: boolean,
  firstRound?: [string | null, string | null][],
): Promise<string[]> {
  const plan = planBracket(size, withThirdPlace);
  const sorted = [...plan].sort((a, b) => KO_ORDER.indexOf(a.phase) - KO_ORDER.indexOf(b.phase) || a.slot - b.slot);
  const firstPhase = sorted[0].phase;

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
          if (p.phase === firstPhase && firstRound) return firstRound[p.slot]?.[side === "a" ? 0 : 1] ?? null;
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
  return sorted.filter((p) => p.phase === firstPhase).map((p) => idByKey.get(p.key)!);
}

/** Estrutura vazia do mata-mata no tamanho escolhido pelo admin. */
export async function generateBracket(categoryId: string, size: BracketSize, withThirdPlace: boolean): Promise<void> {
  await db().transaction(async (tx) => {
    await createBracketStructure(tx, categoryId, size, withThirdPlace);
  });
}

/**
 * Coloca as duplas na 1ª rodada e resolve os BYEs: quem não tem adversário
 * avança direto para o jogo seguinte (sem contar vitória).
 */
async function placeFirstRound(tx: DbExecutor, firstRoundIds: string[], games: [string | null, string | null][], labelOf: (id: string | null, fallback: string | null) => string | null) {
  for (const [i, [a, b]] of games.entries()) {
    const [current] = await tx.select().from(matches).where(eq(matches.id, firstRoundIds[i])).limit(1);
    const bye = (a === null) !== (b === null);
    const placed: Match = {
      ...current,
      pairAId: a,
      pairBId: b,
      sourceA: a ? labelOf(a, current.sourceA) : bye ? BYE : current.sourceA,
      sourceB: b ? labelOf(b, current.sourceB) : bye ? BYE : current.sourceB,
      scoreA: null,
      scoreB: null,
      winnerPairId: bye ? (a ?? b) : null,
      status: bye ? "finished" : "scheduled",
    };
    await tx
      .update(matches)
      .set({
        pairAId: placed.pairAId,
        pairBId: placed.pairBId,
        sourceA: placed.sourceA,
        sourceB: placed.sourceB,
        scoreA: null,
        scoreB: null,
        winnerPairId: placed.winnerPairId,
        status: placed.status,
      })
      .where(eq(matches.id, current.id));
    if (bye) await propagate(tx, { ...current, winnerPairId: null }, placed);
  }
}

/** Zera duplas e placares de todo o mata-mata, mantendo a estrutura (para preencher de novo). */
async function clearKnockout(tx: DbExecutor, categoryId: string): Promise<void> {
  await tx
    .update(matches)
    .set({ pairAId: null, pairBId: null, scoreA: null, scoreB: null, winnerPairId: null, status: "scheduled" })
    .where(and(eq(matches.categoryId, categoryId), ne(matches.phase, "group")));
}

const QUALIFIER_LABEL = /^(\d+)º (\S+)$/;

/**
 * Mata-mata a partir dos grupos: os `perGroup` melhores de cada grupo, cruzando
 * 1º contra último e evitando confronto do mesmo grupo na 1ª rodada. Se a conta
 * não fechar 2/4/8/16, os melhores 1ºs colocados ganham BYE.
 * Cria a estrutura com as origens ("1º A") e, se a fase de grupos já acabou, já preenche.
 */
export async function generateKnockoutFromGroups(categoryId: string, perGroup: number, withThirdPlace: boolean): Promise<string> {
  const board = await loadCategoryBoard(categoryId);
  if (!board) throw new DomainError("Categoria não encontrada.");
  if (board.groups.length === 0) throw new DomainError("Faça o sorteio dos grupos antes.");
  let plan;
  try {
    plan = planGroupKnockout(
      board.standings.map((s) => ({ name: s.group.name, size: s.rows.length })),
      perGroup,
    );
  } catch (error) {
    throw new DomainError((error as Error).message);
  }
  const firstRound = plan.games.map(([a, b]) => [a?.item ?? (b ? BYE : null), b?.item ?? (a ? BYE : null)] as [string | null, string | null]);
  // Disputa de 3º só faz sentido se as duas semis forem jogos de verdade.
  const third = withThirdPlace && !(plan.size === 4 && plan.qualifiers < 4);

  await db().transaction(async (tx) => {
    await createBracketStructure(tx, categoryId, plan.size, third, firstRound);
  });

  const groupMatches = board.matches.filter((m) => m.phase === "group");
  const groupStageDone = groupMatches.length > 0 && groupMatches.every((m) => m.status === "finished");
  if (groupStageDone) {
    await fillBracketFromGroups(categoryId);
    return `Mata-mata de ${plan.size} criado com ${plan.qualifiers} classificados e já preenchido pela tabela.`;
  }
  const byes = plan.size - plan.qualifiers;
  return `Mata-mata de ${plan.size} criado com ${plan.qualifiers} classificados${byes ? ` (${byes} BYE)` : ""}. Preencha quando os grupos acabarem.`;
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
  const byLabel = new Map(qualified.map((q) => [q.label, q.item]));
  const labelOf = (id: string | null, fallback: string | null) => qualified.find((q) => q.item === id)?.label ?? fallback;

  // Estrutura criada pelos grupos ("1º A", "BYE"): respeita exatamente essas vagas.
  const sources = firstRound.flatMap((m) => [m.sourceA, m.sourceB]);
  const planned = sources.every((src) => src === BYE || src === null || QUALIFIER_LABEL.test(src)) && sources.some((src) => src && QUALIFIER_LABEL.test(src));
  const games: [string | null, string | null][] = planned
    ? firstRound.map((m) => [m.sourceA && m.sourceA !== BYE ? byLabel.get(m.sourceA) ?? null : null, m.sourceB && m.sourceB !== BYE ? byLabel.get(m.sourceB) ?? null : null])
    : seedGroupQualifiers(qualified, size);

  await db().transaction(async (tx) => {
    await clearKnockout(tx, categoryId);
    await placeFirstRound(
      tx,
      firstRound.map((m) => m.id),
      games,
      labelOf,
    );
  });
}

/**
 * Chave direta sorteada (sem fase de grupos): todas as duplas da categoria
 * entram em ordem aleatória; as vagas que sobram viram BYE.
 */
export async function drawKnockoutOnly(categoryId: string, withThirdPlace: boolean, rng: Rng = Math.random): Promise<string> {
  await assertOnlyPaidPairs(categoryId);
  const pairRows = await db().select({ id: pairs.id }).from(pairs).where(eq(pairs.categoryId, categoryId));
  let draw;
  try {
    draw = drawKnockout(
      pairRows.map((p) => p.id),
      rng,
    );
  } catch (error) {
    throw new DomainError((error as Error).message);
  }
  const third = withThirdPlace && !(draw.size === 4 && pairRows.length < 4);
  await db().transaction(async (tx) => {
    await tx.delete(matches).where(and(eq(matches.categoryId, categoryId), eq(matches.phase, "group")));
    await tx.update(pairs).set({ groupId: null, seed: null }).where(eq(pairs.categoryId, categoryId));
    await tx.delete(groups).where(eq(groups.categoryId, categoryId));
    const ids = await createBracketStructure(tx, categoryId, draw.size, third);
    await placeFirstRound(tx, ids, draw.games, (_id, fallback) => fallback);
  });
  const byes = draw.size - pairRows.length;
  return `Chave de ${draw.size} sorteada com ${pairRows.length} duplas${byes ? ` (${byes} BYE)` : ""}.`;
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
