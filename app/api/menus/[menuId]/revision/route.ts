import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { menuMembers, menus } from "@/lib/db/schema";
import { getPerson } from "@/lib/session";

/** Numéro de la dernière version du menu : une réponse minuscule, demandée souvent. */
export async function GET(_: Request, { params }: { params: Promise<{ menuId: string }> }) {
  const id = z.uuid().safeParse((await params).menuId);
  const person = await getPerson();
  if (!person || !id.success) return new Response(null, { status: 404 });
  const db = await getDb();
  const [menu] = await db.select({ revision: menus.revision }).from(menus)
    .innerJoin(menuMembers, and(eq(menuMembers.menuId, menus.id), eq(menuMembers.personId, person.id)))
    .where(eq(menus.id, id.data));
  if (!menu) return new Response(null, { status: 404 });
  return new Response(String(menu.revision), { headers: { "cache-control": "no-store" } });
}
