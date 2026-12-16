ALTER TABLE "categories" ADD COLUMN "simulation_of_id" uuid;--> statement-breakpoint
ALTER TABLE "pairs" ADD COLUMN "player1_user_id" uuid;--> statement-breakpoint
ALTER TABLE "pairs" ADD COLUMN "player2_user_id" uuid;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_simulation_of_id_categories_id_fk" FOREIGN KEY ("simulation_of_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_player1_user_id_users_id_fk" FOREIGN KEY ("player1_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pairs" ADD CONSTRAINT "pairs_player2_user_id_users_id_fk" FOREIGN KEY ("player2_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_simulation_of_id_unique" UNIQUE("simulation_of_id");