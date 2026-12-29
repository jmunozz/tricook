import "server-only";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Une seule connexion par processus, y compris quand Next recharge les modules.
const store = globalThis as typeof globalThis & { __lemenuDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  return (store.__lemenuDb ??= open().catch((error) => {
    store.__lemenuDb = undefined;
    throw error;
  }));
}

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const [{ drizzle }, { Pool }] = await Promise.all([import("drizzle-orm/node-postgres"), import("pg")]);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    // Une connexion au repos coupée (base redémarrée) ne doit pas arrêter l'app : la suivante se reconnecte.
    pool.on("error", (error) => console.error("Connexion à la base perdue :", error.message));
    return drizzle(pool, { schema }) as unknown as Db;
  }

  // Sans base configurée : Postgres embarqué, dans un dossier local. Réservé au développement et aux tests.
  if (process.env.NODE_ENV === "production" && !process.env.PGLITE_DIR) {
    throw new Error("DATABASE_URL n'est pas définie.");
  }
  const [{ drizzle }, { migrate }, { PGlite }] = await Promise.all([
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
    import("@electric-sql/pglite"),
  ]);
  const db = drizzle(new PGlite(process.env.PGLITE_DIR ?? ".data"), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as Db;
}
