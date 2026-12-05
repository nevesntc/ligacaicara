import { categories, tournaments } from "../src/lib/db/schema";
import { slugify } from "../src/lib/services/slug";
import { scriptDb } from "./_db.mts";

/**
 * Cria o evento e as categorias iniciais (só se ainda não existir evento).
 * Horários e valores são provisórios: ajuste pelo painel do admin.
 */
const { db, close } = scriptDb();

const existing = await db.select({ id: tournaments.id }).from(tournaments).limit(1);
if (existing.length) {
  console.log("Evento já existe — nada a fazer.");
} else {
  const [t] = await db
    .insert(tournaments)
    .values({
      name: "Liga Caiçara FTV",
      slug: slugify("Liga Caiçara FTV"),
      location: "Praia do Arrastão",
      city: "São Sebastião - SP",
      startsOn: "2027-02-27",
      endsOn: "2027-02-28",
      description: "Torneio de futevôlei em duplas na Praia do Arrastão.",
    })
    .returning();

  const initial = [
    { name: "Misto Iniciante", day: "2027-02-27", startTime: "08:00" },
    { name: "Masculino Iniciante", day: "2027-02-27", startTime: "13:00" },
    { name: "Feminino Livre", day: "2027-02-28", startTime: "08:00" },
    { name: "Masculino A+B", day: "2027-02-28", startTime: "13:00" },
  ];
  await db.insert(categories).values(
    initial.map((c, i) => ({
      ...c,
      tournamentId: t.id,
      slug: slugify(c.name),
      priceCents: 0, // defina o valor no painel antes de abrir as inscrições
      pointsToWin: 18,
      sortOrder: i,
    })),
  );
  console.log("✔ Evento e 4 categorias criados. Defina valores e horários no painel do admin.");
}
await close();
