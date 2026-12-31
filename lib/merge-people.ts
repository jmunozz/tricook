import { eq, inArray, sql } from "drizzle-orm";
import type { Db } from "./db";
import { extractions, favorites, menuMembers, menus, people, recipes, sessions, slotRecipes } from "./db/schema";

/** Rattache à un compte tout ce qui a été fait avec un simple pseudo, puis oublie le pseudo. */
export async function mergePeople(db: Db, guestId: string, accountId: string): Promise<void> {
  if (guestId === accountId) return;
  await db.transaction(async (tx) => {
    const [guest] = await tx.select().from(people).where(eq(people.id, guestId));
    if (!guest) return;
    await tx.update(recipes).set({ authorId: accountId }).where(eq(recipes.authorId, guestId));
    await tx.update(menus).set({ createdBy: accountId }).where(eq(menus.createdBy, guestId));
    await tx.update(slotRecipes).set({ proposedBy: accountId }).where(eq(slotRecipes.proposedBy, guestId));
    await tx.update(extractions).set({ personId: accountId }).where(eq(extractions.personId, guestId));
    await tx.update(sessions).set({ personId: accountId }).where(eq(sessions.personId, guestId));

    const memberships = await tx.select().from(menuMembers).where(eq(menuMembers.personId, guestId));
    if (memberships.length) {
      await tx.insert(menuMembers).values(memberships.map((m) => ({ ...m, personId: accountId }))).onConflictDoNothing();
      await tx.update(menus).set({ revision: sql`${menus.revision} + 1` }).where(inArray(menus.id, memberships.map((m) => m.menuId)));
    }
    const liked = await tx.select().from(favorites).where(eq(favorites.personId, guestId));
    if (liked.length) await tx.insert(favorites).values(liked.map((f) => ({ ...f, personId: accountId }))).onConflictDoNothing();

    if (guest.currentMenuId) await tx.update(people).set({ currentMenuId: guest.currentMenuId }).where(eq(people.id, accountId));
    await tx.delete(people).where(eq(people.id, guestId));
  });
}
