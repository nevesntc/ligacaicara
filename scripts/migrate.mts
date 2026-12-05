import { migrate } from "drizzle-orm/node-postgres/migrator";
import { scriptDb } from "./_db.mts";

const { db, close } = scriptDb({ direct: true });
await migrate(db, { migrationsFolder: "drizzle" });
console.log("✔ Migrações aplicadas.");
await close();
