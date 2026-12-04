CREATE TYPE "public"."category_status" AS ENUM('upcoming', 'in_progress', 'finished');--> statement-breakpoint
CREATE TYPE "public"."match_phase" AS ENUM('group', 'round_of_16', 'quarterfinal', 'semifinal', 'third_place', 'final');--> statement-breakpoint
CREATE TYPE "public"."match_side" AS ENUM('a', 'b');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('scheduled', 'live', 'finished');--> statement-breakpoint
CREATE TYPE "public"."registration_status" AS ENUM('pending', 'paid', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('participant', 'admin');--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"day" date NOT NULL,
	"start_time" text DEFAULT '08:00' NOT NULL,
	"status" "category_status" DEFAULT 'upcoming' NOT NULL,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"points_to_win" integer DEFAULT 18 NOT NULL,
	"max_pairs" integer,
	"registration_open" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"phase" "match_phase" NOT NULL,
	"group_id" uuid,
	"round" integer,
	"slot" integer,
	"pair_a_id" uuid,
	"pair_b_id" uuid,
	"source_a" text,
	"source_b" text,
	"score_a" integer,
	"score_b" integer,
	"winner_pair_id" uuid,
	"status" "match_status" DEFAULT 'scheduled' NOT NULL,
	"scheduled_time" text,
	"court" text,
	"next_match_id" uuid,
	"next_match_side" "match_side",
	"loser_next_match_id" uuid,
	"loser_next_match_side" "match_side",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pairs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"seed" text,
	"group_id" uuid,
	"player1_registration_id" uuid,
	"player2_registration_id" uuid,
	"final_position_override" integer,
	"final_label_override" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pairs_player1_registration_id_unique" UNIQUE("player1_registration_id"),
	CONSTRAINT "pairs_player2_registration_id_unique" UNIQUE("player2_registration_id")
);
--> statement-breakpoint
CREATE TABLE "registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"status" "registration_status" DEFAULT 'pending' NOT NULL,
	"amount_cents" integer NOT NULL,
	"partner_name" text,
	"mp_preference_id" text,
	"mp_payment_id" text,
	"mp_status" text,
	"paid_at" timestamp with time zone,
	"paid_manually" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "standing_adjustments" (
	"pair_id" uuid PRIMARY KEY NOT NULL,
	"position_override" integer,
	"wins_adjust" integer DEFAULT 0 NOT NULL,
	"losses_adjust" integer DEFAULT 0 NOT NULL,
	"points_for_adjust" integer DEFAULT 0 NOT NULL,
	"points_against_adjust" integer DEFAULT 0 NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "tournaments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"city" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"password_hash" text NOT NULL,
	"role" "user_role" DEFAULT 'participant' NOT NULL,
	"lgpd_consent_at" timestamp with time zone NOT NULL,
	"lgpd_consent_version" text NOT NULL,
	"failed_login_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_pair_a_id_pairs_id_fk" FOREIGN KEY ("pair_a_id") REFERENCES "public"."pairs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_pair_b_id_pairs_id_fk" FOREIGN KEY ("pair_b_id") REFERENCES "public"."pairs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_winner_pair_id_pairs_id_fk" FOREIGN KEY ("winner_pair_id") REFERENCES "public"."pairs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_next_match_id_matches_id_fk" FOREIGN KEY ("next_match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_loser_next_match_id_matches_id_fk" FOREIGN KEY ("loser_next_match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_player1_registration_id_registrations_id_fk" FOREIGN KEY ("player1_registration_id") REFERENCES "public"."registrations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_player2_registration_id_registrations_id_fk" FOREIGN KEY ("player2_registration_id") REFERENCES "public"."registrations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_adjustments" ADD CONSTRAINT "standing_adjustments_pair_id_pairs_id_fk" FOREIGN KEY ("pair_id") REFERENCES "public"."pairs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "categories_tournament_idx" ON "categories" USING btree ("tournament_id");--> statement-breakpoint
CREATE UNIQUE INDEX "groups_category_name_uq" ON "groups" USING btree ("category_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "matches_category_number_uq" ON "matches" USING btree ("category_id","number");--> statement-breakpoint
CREATE INDEX "matches_category_phase_idx" ON "matches" USING btree ("category_id","phase");--> statement-breakpoint
CREATE INDEX "pairs_category_idx" ON "pairs" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_user_category_uq" ON "registrations" USING btree ("user_id","category_id");--> statement-breakpoint
CREATE INDEX "registrations_category_status_idx" ON "registrations" USING btree ("category_id","status");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");