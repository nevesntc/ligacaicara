ALTER TABLE "tournaments" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "archived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Eventos que já existem ganham o endereço a partir do nome (sem acentos e espaços).
UPDATE "tournaments" SET "slug" = trim(both '-' from regexp_replace(
  lower(translate("name", 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
  '[^a-z0-9]+', '-', 'g')) WHERE "slug" IS NULL;--> statement-breakpoint
-- Se dois eventos tiverem o mesmo nome, o mais novo ganha um sufixo.
UPDATE "tournaments" t SET "slug" = t."slug" || '-' || substr(t."id"::text, 1, 6)
  WHERE EXISTS (SELECT 1 FROM "tournaments" o WHERE o."slug" = t."slug" AND o."created_at" < t."created_at");--> statement-breakpoint
ALTER TABLE "tournaments" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_slug_unique" UNIQUE("slug");
