import { eq } from "drizzle-orm";
import { hashPassword } from "../src/lib/auth/password";
import { users } from "../src/lib/db/schema";
import { scriptDb } from "./_db.mts";

/**
 * Cria (ou promove) o administrador a partir de ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD.
 * Rode localmente apontando DATABASE_URL para o banco de produção; não há cadastro público de admin.
 */
const name = process.env.ADMIN_NAME ?? "Administrador";
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";

if (!email || password.length < 10) {
  console.error("Defina ADMIN_EMAIL e ADMIN_PASSWORD (mínimo 10 caracteres).");
  process.exit(1);
}

const { db, close } = scriptDb();
const passwordHash = await hashPassword(password);
const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);

if (existing) {
  await db.update(users).set({ role: "admin", passwordHash, name }).where(eq(users.id, existing.id));
  console.log(`✔ ${email} agora é administrador (senha atualizada).`);
} else {
  await db.insert(users).values({
    name,
    email,
    passwordHash,
    role: "admin",
    lgpdConsentAt: new Date(),
    lgpdConsentVersion: "admin",
  });
  console.log(`✔ Administrador ${email} criado.`);
}
await close();
