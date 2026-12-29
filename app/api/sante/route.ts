import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Pour l'hébergeur : l'app répond et joint sa base. */
export async function GET() {
  try {
    await (await getDb()).execute(sql`select 1`);
    return new Response("ok");
  } catch (error) {
    console.error("La base ne répond pas :", error instanceof Error ? error.message : error);
    return new Response("base injoignable", { status: 503 });
  }
}
