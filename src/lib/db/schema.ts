import { relations } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  customType,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/* ─── Contas e sessões ─────────────────────────────────────────── */

export const userRole = pgEnum("user_role", ["participant", "admin"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("participant"),
  lgpdConsentAt: timestamp("lgpd_consent_at", { withTimezone: true }).notNull(),
  lgpdConsentVersion: text("lgpd_consent_version").notNull(),
  /** Data da última troca de foto (null = sem foto). Também serve para invalidar o cache da imagem. */
  photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
  failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  ...timestamps,
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** Foto de perfil (já redimensionada no navegador, ~256px, poucos KB). Separada para não pesar nas consultas de usuário. */
export const userPhotos = pgTable("user_photos", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mimeType: text("mime_type").notNull(),
  data: bytea("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 do token do cookie: o token em si nunca é salvo. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/* ─── Evento e categorias ──────────────────────────────────────── */

export const tournaments = pgTable("tournaments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Endereço público do evento: /evento/{slug}. */
  slug: text("slug").notNull().unique(),
  /** Evento arquivado: some do site e das inscrições, mas os dados ficam guardados. */
  archived: boolean("archived").notNull().default(false),
  location: text("location").notNull(),
  city: text("city").notNull(),
  startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on").notNull(),
  description: text("description"),
  ...timestamps,
});

export const categoryStatus = pgEnum("category_status", ["upcoming", "in_progress", "finished"]);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    day: date("day").notNull(),
    startTime: text("start_time").notNull().default("08:00"),
    status: categoryStatus("status").notNull().default("upcoming"),
    /** Valor da inscrição por atleta, em centavos. */
    priceCents: integer("price_cents").notNull().default(0),
    pointsToWin: integer("points_to_win").notNull().default(18),
    maxPairs: integer("max_pairs"),
    registrationOpen: boolean("registration_open").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    /**
     * Simulação interna do admin: cópia escondida da categoria real, com duplas,
     * grupos e jogos próprios. Nunca aparece no site nem recebe inscrição.
     */
    simulationOfId: uuid("simulation_of_id")
      .unique()
      .references((): AnyPgColumn => categories.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("categories_tournament_idx").on(t.tournamentId)],
);

/* ─── Inscrições e pagamentos ──────────────────────────────────── */

/** refunded = pagamento devolvido (reembolso ou estorno/chargeback no Mercado Pago). */
export const registrationStatus = pgEnum("registration_status", ["pending", "paid", "cancelled", "refunded"]);

export const registrations = pgTable(
  "registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    status: registrationStatus("status").notNull().default("pending"),
    amountCents: integer("amount_cents").notNull(),
    /** Parceiro(a) indicado: um atleta cadastrado (partnerUserId) ou só o nome completo digitado. */
    partnerUserId: uuid("partner_user_id").references(() => users.id, { onDelete: "set null" }),
    partnerName: text("partner_name"),
    mpPreferenceId: text("mp_preference_id"),
    mpPaymentId: text("mp_payment_id"),
    mpStatus: text("mp_status"),
    /** Detalhe do Mercado Pago (ex.: cc_rejected_insufficient_amount, partially_refunded). */
    mpStatusDetail: text("mp_status_detail"),
    mpUpdatedAt: timestamp("mp_updated_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paidManually: boolean("paid_manually").notNull().default(false),
    /** Conferência do admin depois do pagamento (dupla/categoria ok). Pago sem isso = "em confirmação". */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("registrations_user_category_uq").on(t.userId, t.categoryId),
    index("registrations_category_status_idx").on(t.categoryId, t.status),
  ],
);

/**
 * Histórico de pagamento: cada consulta ao Mercado Pago (webhook, retorno do
 * checkout ou "consultar" no painel) que muda alguma coisa vira uma linha.
 */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    registrationId: uuid("registration_id")
      .notNull()
      .references(() => registrations.id, { onDelete: "cascade" }),
    mpPaymentId: text("mp_payment_id").notNull(),
    status: text("status").notNull(),
    statusDetail: text("status_detail"),
    amountCents: integer("amount_cents").notNull(),
    refundedCents: integer("refunded_cents").notNull().default(0),
    source: text("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payment_events_registration_idx").on(t.registrationId, t.createdAt)],
);

/* ─── Competição ───────────────────────────────────────────────── */

export const groups = pgTable(
  "groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("groups_category_name_uq").on(t.categoryId, t.name)],
);

export const pairs = pgTable(
  "pairs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Ex.: "A1" — posição de sorteio dentro do grupo. */
    seed: text("seed"),
    groupId: uuid("group_id").references(() => groups.id, { onDelete: "set null" }),
    player1RegistrationId: uuid("player1_registration_id")
      .unique()
      .references(() => registrations.id, { onDelete: "set null" }),
    player2RegistrationId: uuid("player2_registration_id")
      .unique()
      .references(() => registrations.id, { onDelete: "set null" }),
    /** Só na simulação: atletas cadastrados direto (sem inscrição nem pagamento). */
    player1UserId: uuid("player1_user_id").references(() => users.id, { onDelete: "set null" }),
    player2UserId: uuid("player2_user_id").references(() => users.id, { onDelete: "set null" }),
    /** Ajustes manuais da classificação final (sobrepõem o cálculo automático). */
    finalPositionOverride: integer("final_position_override"),
    finalLabelOverride: text("final_label_override"),
    ...timestamps,
  },
  (t) => [index("pairs_category_idx").on(t.categoryId)],
);

/** Ajustes manuais da tabela de um grupo, por dupla. */
export const standingAdjustments = pgTable("standing_adjustments", {
  pairId: uuid("pair_id")
    .primaryKey()
    .references(() => pairs.id, { onDelete: "cascade" }),
  positionOverride: integer("position_override"),
  winsAdjust: integer("wins_adjust").notNull().default(0),
  lossesAdjust: integer("losses_adjust").notNull().default(0),
  pointsForAdjust: integer("points_for_adjust").notNull().default(0),
  pointsAgainstAdjust: integer("points_against_adjust").notNull().default(0),
  note: text("note"),
});

export const matchPhase = pgEnum("match_phase", [
  "group",
  "round_of_16",
  "quarterfinal",
  "semifinal",
  "third_place",
  "final",
]);
export const matchStatus = pgEnum("match_status", ["scheduled", "live", "finished"]);
export const matchSide = pgEnum("match_side", ["a", "b"]);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    phase: matchPhase("phase").notNull(),
    groupId: uuid("group_id").references(() => groups.id, { onDelete: "cascade" }),
    round: integer("round"),
    /** Posição do jogo dentro da fase do mata-mata (0, 1, 2...). */
    slot: integer("slot"),
    pairAId: uuid("pair_a_id").references(() => pairs.id, { onDelete: "set null" }),
    pairBId: uuid("pair_b_id").references(() => pairs.id, { onDelete: "set null" }),
    /** Texto exibido enquanto a dupla não está definida. Ex.: "1º A", "Vencedor J25". */
    sourceA: text("source_a"),
    sourceB: text("source_b"),
    scoreA: integer("score_a"),
    scoreB: integer("score_b"),
    winnerPairId: uuid("winner_pair_id").references(() => pairs.id, { onDelete: "set null" }),
    status: matchStatus("status").notNull().default("scheduled"),
    scheduledTime: text("scheduled_time"),
    court: text("court"),
    nextMatchId: uuid("next_match_id").references((): AnyPgColumn => matches.id, { onDelete: "set null" }),
    nextMatchSide: matchSide("next_match_side"),
    loserNextMatchId: uuid("loser_next_match_id").references((): AnyPgColumn => matches.id, { onDelete: "set null" }),
    loserNextMatchSide: matchSide("loser_next_match_side"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("matches_category_number_uq").on(t.categoryId, t.number),
    index("matches_category_phase_idx").on(t.categoryId, t.phase),
  ],
);

/* ─── Relações (para consultas com `with`) ─────────────────────── */

export const usersRelations = relations(users, ({ many }) => ({
  registrations: many(registrations),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  tournament: one(tournaments, { fields: [categories.tournamentId], references: [tournaments.id] }),
  registrations: many(registrations),
}));

export const registrationsRelations = relations(registrations, ({ one }) => ({
  user: one(users, { fields: [registrations.userId], references: [users.id] }),
  category: one(categories, { fields: [registrations.categoryId], references: [categories.id] }),
}));

export type User = typeof users.$inferSelect;
export type Tournament = typeof tournaments.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Registration = typeof registrations.$inferSelect;
export type PaymentEvent = typeof paymentEvents.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type Pair = typeof pairs.$inferSelect;
export type Match = typeof matches.$inferSelect;
export type StandingAdjustment = typeof standingAdjustments.$inferSelect;
export type MatchPhase = (typeof matchPhase.enumValues)[number];
export type MatchStatus = (typeof matchStatus.enumValues)[number];
export type CategoryStatus = (typeof categoryStatus.enumValues)[number];
export type RegistrationStatus = (typeof registrationStatus.enumValues)[number];
