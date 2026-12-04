import { eq } from "drizzle-orm";
import { hashPassword } from "../src/lib/auth/password";
import { categories, registrations, users } from "../src/lib/db/schema";
import { scriptDb } from "./_db.mts";

/**
 * SOMENTE DESENVOLVIMENTO: cria 20 atletas fictícios com inscrição paga em "Misto Iniciante"
 * para testar a montagem de duplas, grupos e chaveamento. Não rode em produção.
 */
if (process.env.NODE_ENV === "production" || /neon\.tech/.test(process.env.DATABASE_URL ?? "")) {
  console.error("seed-demo é só para banco local.");
  process.exit(1);
}

const { db, close } = scriptDb();
const [category] = await db.select().from(categories).where(eq(categories.slug, "misto-iniciante")).limit(1);
if (!category) throw new Error("Rode npm run db:seed antes.");
await db.update(categories).set({ priceCents: 12000 }).where(eq(categories.id, category.id));

const names = ["Ana", "Bruno", "Carla", "Diego", "Elisa", "Fábio", "Gabi", "Hugo", "Isa", "João", "Karen", "Léo", "Mari", "Nando", "Olívia", "Pedro", "Quésia", "Rafa", "Sofia", "Tiago"];
const passwordHash = await hashPassword("Atleta1234");
for (const [i, name] of names.entries()) {
  const email = `atleta${i + 1}@teste.local`;
  const [user] = await db
    .insert(users)
    .values({ name: `${name} Teste`, email, passwordHash, lgpdConsentAt: new Date(), lgpdConsentVersion: "demo" })
    .onConflictDoNothing()
    .returning();
  if (!user) continue;
  await db.insert(registrations).values({
    userId: user.id,
    categoryId: category.id,
    amountCents: 12000,
    status: i < 18 ? "paid" : "pending",
    paidAt: i < 18 ? new Date() : null,
    paidManually: true,
  });
}
console.log("✔ 20 atletas de teste criados (18 pagos, 2 pendentes). Senha: Atleta1234");
await close();
