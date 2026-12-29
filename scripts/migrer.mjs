// Met la base à jour avant de lancer l'app. Sans effet si elle l'est déjà.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  if (process.env.PGLITE_DIR) process.exit(0); // La base embarquée se met à jour toute seule.
  console.error("DATABASE_URL n'est pas définie : ajoutez une base Postgres et reliez-la à l'app.");
  process.exit(1);
}

const LOCK = 727_636; // Deux lancements simultanés s'attendent au lieu de se gêner.
const deadline = Date.now() + 60_000;

for (;;) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  client.on("error", () => {});
  try {
    await client.connect();
    await client.query("select pg_advisory_lock($1)", [LOCK]);
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    await client.end();
    console.log("Base à jour.");
    break;
  } catch (error) {
    await client.end().catch(() => {});
    // Au premier déploiement, la base peut démarrer après l'app.
    const starting = ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "ECONNRESET", "57P03"].includes(error.code) || /timeout/i.test(error.message ?? "");
    if (!starting || Date.now() > deadline) {
      console.error("Mise à jour de la base impossible :", error.message || error.code);
      process.exit(1);
    }
    console.log("La base ne répond pas encore, nouvel essai dans 3 secondes.");
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
