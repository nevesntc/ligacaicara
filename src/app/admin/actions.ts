"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/ui/form-message";
import { requireAdmin } from "@/lib/auth/guards";
import { BRACKET_SIZES, type BracketSize } from "@/lib/domain/bracket";
import * as catalog from "@/lib/services/admin-catalog";
import * as competition from "@/lib/services/competition";
import * as simulation from "@/lib/services/simulation";
import { DomainError } from "@/lib/services/errors";
import { createAthleteByAdmin, removeAthleteByAdmin } from "@/lib/services/accounts";
import { getCategoryById, getTournamentById } from "@/lib/services/catalog";
import {
  deleteRegistrationByAdmin,
  enrollAthleteByAdmin,
  setRegistrationConfirmed,
  setRegistrationStatusByAdmin,
  syncPaymentFromMercadoPago,
} from "@/lib/services/registrations";
import { adminCreateAthleteSchema, firstError, intWithDefault, optionalInt, uuidSchema } from "@/lib/validation";

/**
 * Toda ação do painel passa por aqui: exige admin, valida a entrada com zod,
 * converte erros de regra em mensagem e atualiza as telas.
 */
function adminAction<S extends z.ZodType>(schema: S, handler: (data: z.infer<S>) => Promise<string | void>) {
  return async (_prev: FormState, formData: FormData): Promise<FormState> => {
    await requireAdmin();
    const parsed = schema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { message: firstError(parsed.error) };
    try {
      const message = await handler(parsed.data);
      revalidatePath("/", "layout");
      return { ok: true, message: message || "Salvo!" };
    } catch (error) {
      unstable_rethrow(error);
      if (error instanceof DomainError) return { message: error.message };
      console.error("[admin]", error);
      return { message: "Erro inesperado. Tente novamente." };
    }
  };
}

const text = (max: number) => z.string().trim().max(max);
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const nullableUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.string().uuid().nullable());
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");
const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on");

/* ─── Evento e categorias ──────────────────────────────────────── */

const tournamentFields = {
  name: text(80).min(3, "Nome muito curto."),
  location: text(120).min(2, "Informe o local."),
  city: text(80).min(2, "Informe a cidade."),
  startsOn: isoDate,
  endsOn: isoDate,
  description: nullableText(500),
};

export const createTournamentAction = adminAction(z.object(tournamentFields), async (data) => {
  const id = await catalog.createTournament(data);
  revalidatePath("/", "layout");
  redirect(`/admin/eventos/${id}`);
});

export const saveTournamentAction = adminAction(z.object({ id: uuidSchema, ...tournamentFields }), async ({ id, ...data }) =>
  catalog.updateTournament(id, data),
);

export const setTournamentArchivedAction = adminAction(
  z.object({ id: uuidSchema, archived: z.enum(["true", "false"]) }),
  async ({ id, archived }) => {
    await catalog.setTournamentArchived(id, archived === "true");
    return archived === "true" ? "Evento arquivado: saiu do site e das inscrições." : "Evento reativado.";
  },
);

export const deleteTournamentAction = adminAction(
  z.object({ id: uuidSchema, confirmName: text(80) }),
  async ({ id, confirmName }) => {
    const event = await getTournamentById(id);
    if (!event) return "Evento já foi excluído.";
    if (confirmName !== event.name) throw new DomainError("Para excluir, digite o nome do evento exatamente como está.");
    await catalog.deleteTournament(id);
    revalidatePath("/", "layout");
    redirect("/admin/eventos");
  },
);

const categoryFields = {
  name: text(60).min(2, "Informe o nome."),
  day: isoDate,
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido."),
  status: z.enum(["upcoming", "in_progress", "finished"]),
  price: z
    .string()
    .transform((v) => Math.round(Number(v.replace(/\./g, "").replace(",", ".")) * 100))
    .refine((v) => Number.isFinite(v) && v >= 0 && v <= 10_000_00, "Valor inválido."),
  pointsToWin: z.coerce.number().int().min(1).max(50),
  maxPairs: optionalInt(2, 256),
  registrationOpen: checkbox,
  sortOrder: intWithDefault(0, 99),
};

export const createCategoryAction = adminAction(
  z.object({ tournamentId: uuidSchema, ...categoryFields }),
  async ({ price, ...data }) => catalog.createCategory({ ...data, priceCents: price }),
);

export const updateCategoryAction = adminAction(z.object({ id: uuidSchema, ...categoryFields }), async ({ id, price, ...data }) =>
  catalog.updateCategory(id, { ...data, priceCents: price }),
);

export const deleteCategoryAction = adminAction(z.object({ id: uuidSchema }), async ({ id }) => {
  const category = await getCategoryById(id);
  await catalog.deleteCategory(id);
  revalidatePath("/", "layout");
  redirect(category ? `/admin/eventos/${category.tournamentId}` : "/admin/eventos");
});

/* ─── Inscrições ───────────────────────────────────────────────── */

export const setRegistrationStatusAction = adminAction(
  z.object({ registrationId: uuidSchema, status: z.enum(["pending", "paid", "cancelled"]) }),
  async ({ registrationId, status }) => setRegistrationStatusByAdmin(registrationId, status),
);

export const deleteRegistrationAction = adminAction(z.object({ registrationId: uuidSchema }), async ({ registrationId }) =>
  deleteRegistrationByAdmin(registrationId),
);

export const setRegistrationConfirmedAction = adminAction(
  z.object({ registrationId: uuidSchema, confirmed: z.enum(["true", "false"]) }),
  async ({ registrationId, confirmed }) => {
    await setRegistrationConfirmed(registrationId, confirmed === "true");
    return confirmed === "true" ? "Inscrição confirmada." : "Voltou para em confirmação.";
  },
);

export const resyncPaymentAction = adminAction(z.object({ paymentId: z.string().regex(/^\d+$/) }), async ({ paymentId }) => {
  const result = await syncPaymentFromMercadoPago(paymentId, "admin");
  return result ? `Status atualizado: ${result.status}` : "Pagamento não corresponde a nenhuma inscrição.";
});

/* ─── Atletas ──────────────────────────────────────────────────── */

export const createAthleteAction = adminAction(adminCreateAthleteSchema, async ({ name, email, phone, password }) => {
  const user = await createAthleteByAdmin({ name, email, phone, password });
  return `Conta de ${user.name} criada. A pessoa já pode entrar com ${user.email} e a senha definida.`;
});

export const enrollAthleteAction = adminAction(
  z.object({ categoryId: uuidSchema, userId: uuidSchema, paid: checkbox }),
  async ({ categoryId, userId, paid }) => enrollAthleteByAdmin(userId, categoryId, paid),
);

export const removeAthleteAction = adminAction(z.object({ userId: uuidSchema }), async ({ userId }) => removeAthleteByAdmin(userId));

/* ─── Duplas ───────────────────────────────────────────────────── */

export const createPairAction = adminAction(
  z.object({
    categoryId: uuidSchema,
    player1RegistrationId: nullableUuid,
    player2RegistrationId: nullableUuid,
    name: nullableText(80),
    seed: nullableText(6),
  }),
  async (data) => {
    await competition.createPair(data);
    return "Dupla criada.";
  },
);

export const assignPairPlayerAction = adminAction(
  z.object({ pairId: uuidSchema, registrationId: uuidSchema }),
  async ({ pairId, registrationId }) => competition.assignPairPlayer(pairId, registrationId),
);

export const updatePairAction = adminAction(
  z.object({
    pairId: uuidSchema,
    name: text(80),
    seed: nullableText(6),
    groupId: nullableUuid,
    finalPositionOverride: optionalInt(1, 256),
    finalLabelOverride: nullableText(60),
  }),
  async ({ pairId, ...data }) => competition.updatePair(pairId, data),
);

export const deletePairAction = adminAction(z.object({ pairId: uuidSchema }), async ({ pairId }) => {
  await competition.deletePair(pairId);
  return "Dupla removida.";
});

/* ─── Grupos ───────────────────────────────────────────────────── */

export const createGroupAction = adminAction(z.object({ categoryId: uuidSchema, name: text(4).min(1) }), async ({ categoryId, name }) =>
  competition.createGroup(categoryId, name),
);

export const deleteGroupAction = adminAction(z.object({ groupId: uuidSchema }), async ({ groupId }) => {
  await competition.deleteGroup(groupId);
  return "Grupo removido.";
});

export const distributePairsAction = adminAction(z.object({ categoryId: uuidSchema }), async ({ categoryId }) => {
  await competition.distributePairsIntoGroups(categoryId);
  return "Duplas distribuídas nos grupos.";
});

export const drawGroupStageAction = adminAction(
  z.object({ categoryId: uuidSchema, groupCount: z.coerce.number().int("Quantidade de grupos inválida.").min(1, "Pelo menos 1 grupo.").max(16) }),
  async ({ categoryId, groupCount }) => competition.drawGroupStage(categoryId, groupCount),
);

export const generateGroupMatchesAction = adminAction(z.object({ categoryId: uuidSchema }), async ({ categoryId }) => {
  await competition.generateGroupMatches(categoryId);
  return "Jogos da fase de grupos gerados.";
});

export const saveAdjustmentAction = adminAction(
  z.object({
    pairId: uuidSchema,
    positionOverride: optionalInt(1, 64),
    winsAdjust: intWithDefault(),
    lossesAdjust: intWithDefault(),
    pointsForAdjust: intWithDefault(-9999, 9999),
    pointsAgainstAdjust: intWithDefault(-9999, 9999),
    note: nullableText(60),
  }),
  async ({ pairId, ...data }) => competition.saveStandingAdjustment(pairId, data),
);

/* ─── Mata-mata e jogos ────────────────────────────────────────── */

export const generateBracketAction = adminAction(
  z.object({
    categoryId: uuidSchema,
    size: z.coerce.number().refine((n): n is BracketSize => BRACKET_SIZES.includes(n as BracketSize), "Tamanho inválido."),
    thirdPlace: checkbox,
  }),
  async ({ categoryId, size, thirdPlace }) => {
    await competition.generateBracket(categoryId, size as BracketSize, thirdPlace);
    return "Chaveamento criado.";
  },
);

export const fillBracketAction = adminAction(z.object({ categoryId: uuidSchema }), async ({ categoryId }) => {
  await competition.fillBracketFromGroups(categoryId);
  return "Classificados colocados no mata-mata.";
});

export const generateKnockoutFromGroupsAction = adminAction(
  z.object({ categoryId: uuidSchema, perGroup: z.coerce.number().int().min(1).max(8), thirdPlace: checkbox }),
  async ({ categoryId, perGroup, thirdPlace }) => competition.generateKnockoutFromGroups(categoryId, perGroup, thirdPlace),
);

export const drawKnockoutOnlyAction = adminAction(z.object({ categoryId: uuidSchema, thirdPlace: checkbox }), async ({ categoryId, thirdPlace }) =>
  competition.drawKnockoutOnly(categoryId, thirdPlace),
);

/* ─── Simulação (interna do admin, nunca aparece no site) ──────── */

export const openSimulationAction = adminAction(z.object({ categoryId: uuidSchema }), async ({ categoryId }) => {
  const simId = await simulation.ensureSimulation(categoryId);
  redirect(`/admin/categorias/${simId}`);
});

export const createSimulationPairAction = adminAction(
  z.object({ categoryId: uuidSchema, player1UserId: uuidSchema, player2UserId: uuidSchema, name: nullableText(80) }),
  async ({ categoryId, player1UserId, player2UserId, name }) => {
    await simulation.createSimulationPair(categoryId, player1UserId, player2UserId, name);
    return "Dupla criada na simulação.";
  },
);

export const copyRealPairsAction = adminAction(z.object({ categoryId: uuidSchema }), async ({ categoryId }) =>
  simulation.copyRealPairsToSimulation(categoryId),
);

export const resetSimulationAction = adminAction(z.object({ categoryId: uuidSchema }), async ({ categoryId }) => {
  await simulation.resetSimulation(categoryId);
  return "Simulação zerada.";
});

export const updateMatchAction = adminAction(
  z.object({
    matchId: uuidSchema,
    pairAId: nullableUuid,
    pairBId: nullableUuid,
    scoreA: optionalInt(0, 99),
    scoreB: optionalInt(0, 99),
    winner: z.enum(["auto", "a", "b", "none"]),
    status: z.enum(["scheduled", "live", "finished"]),
    scheduledTime: nullableText(10),
    court: nullableText(10),
  }),
  async ({ matchId, ...data }) => competition.updateMatch(matchId, data),
);

export const createMatchAction = adminAction(
  z.object({
    categoryId: uuidSchema,
    phase: z.enum(["group", "round_of_16", "quarterfinal", "semifinal", "third_place", "final"]),
    groupId: nullableUuid,
  }),
  async ({ categoryId, phase, groupId }) => {
    await competition.createMatch(categoryId, phase, groupId);
    return "Jogo criado.";
  },
);

export const deleteMatchAction = adminAction(z.object({ matchId: uuidSchema }), async ({ matchId }) => {
  await competition.deleteMatch(matchId);
  return "Jogo removido.";
});
