import "server-only";
import { and, asc, desc, eq, exists, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";
import { favorites, menuMembers, menus, people, recipeIngredients, recipes, shoppingChecks, slotRecipes, slots, supplies, type SupplyKind } from "./db/schema";
import { byCourse, type Course } from "./domain/courses";
import { MOMENTS, type Moment } from "./domain/dates";
import type { Need, PantryItem } from "./domain/shopping";
import { scale } from "./domain/units";
import { getPerson, requirePerson } from "./session";

export type SlotRecipe = { id: string; title: string; course: Course; servings: number; by: string; proposedBy: string };
export type Slot = { id: string; date: string; moment: Moment; recipes: SlotRecipe[] };
export type Supply = typeof supplies.$inferSelect;
export type RecipeRow = typeof recipes.$inferSelect;
export type Ingredient = typeof recipeIngredients.$inferSelect;

const isUuid = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

/** Le menu, si la personne y collabore. Sinon, on l'envoie sur la page publique, d'où elle peut le rejoindre. */
export const getMenu = cache(async (menuId: string) => {
  if (!isUuid(menuId)) notFound();
  const person = await getPerson();
  const db = await getDb();
  const [row] = await db.select({ menu: menus, member: menuMembers.personId }).from(menus)
    .leftJoin(menuMembers, and(eq(menuMembers.menuId, menus.id), person ? eq(menuMembers.personId, person.id) : sql`false`))
    .where(eq(menus.id, menuId));
  if (!row) notFound();
  if (!person || !row.member) redirect(`/menu/${row.menu.shareToken}`);
  return { menu: row.menu, person, isCreator: row.menu.createdBy === person.id };
});

export const getSlots = cache(async (menuId: string): Promise<Slot[]> => {
  const db = await getDb();
  const rows = await db
    .select({ id: slots.id, date: slots.date, moment: slots.moment, recipe: { id: recipes.id, title: recipes.title, course: recipes.course, servings: recipes.servings }, by: people.name, proposedBy: slotRecipes.proposedBy })
    .from(slots)
    .leftJoin(slotRecipes, eq(slotRecipes.slotId, slots.id))
    .leftJoin(recipes, eq(recipes.id, slotRecipes.recipeId))
    .leftJoin(people, eq(people.id, slotRecipes.proposedBy))
    .where(eq(slots.menuId, menuId))
    .orderBy(asc(slots.date), asc(slotRecipes.createdAt));

  const bySlot = new Map<string, Slot>();
  for (const r of rows) {
    const slot = bySlot.get(r.id) ?? { id: r.id, date: r.date, moment: r.moment, recipes: [] };
    bySlot.set(r.id, slot);
    if (r.recipe && r.by && r.proposedBy) slot.recipes.push({ ...r.recipe, by: r.by, proposedBy: r.proposedBy });
  }
  const list = [...bySlot.values()];
  for (const s of list) s.recipes.sort(byCourse);
  return list.sort((a, b) => a.date.localeCompare(b.date) || MOMENTS.indexOf(a.moment) - MOMENTS.indexOf(b.moment));
});

export async function getSlot(menuId: string, slotId: string): Promise<Slot> {
  return (await getSlots(menuId)).find((s) => s.id === slotId) ?? notFound();
}

export const getSupplies = cache(async (menuId: string, kind?: SupplyKind): Promise<Supply[]> => {
  const db = await getDb();
  return db.select().from(supplies).where(and(eq(supplies.menuId, menuId), kind ? eq(supplies.kind, kind) : undefined)).orderBy(asc(supplies.createdAt), asc(supplies.id));
});

const SUPPLY_SOURCES: Record<SupplyKind, string> = { "petit-dejeuner": "Petit-déjeuner", apero: "Apéro", placard: "Placard" };

/** Tout ce qu'il faut acheter pour un menu : recettes adaptées au nombre de personnes, et produits du séjour. */
export async function getNeeds(menuId: string, peopleCount: number): Promise<{ needs: Need[]; pantry: PantryItem[] }> {
  const db = await getDb();
  const rows = await db
    .select({ i: recipeIngredients, title: recipes.title, servings: recipes.servings })
    .from(slots)
    .innerJoin(slotRecipes, eq(slotRecipes.slotId, slots.id))
    .innerJoin(recipes, eq(recipes.id, slotRecipes.recipeId))
    .innerJoin(recipeIngredients, eq(recipeIngredients.recipeId, recipes.id))
    .where(eq(slots.menuId, menuId))
    .orderBy(asc(slots.date), asc(slots.moment), asc(slotRecipes.createdAt), asc(recipeIngredients.position)); // « midi » avant « soir »
  const products = (await getSupplies(menuId)).filter((s) => s.name.trim());

  return {
    needs: [
      ...rows.map((r) => ({ name: r.i.name, quantity: scale(r.i.quantity, r.i.unit, r.servings, peopleCount), unit: r.i.unit, aisle: r.i.aisle, source: r.title })),
      ...products.filter((s) => s.kind !== "placard").map((s) => ({ name: s.name, quantity: s.quantity, unit: s.unit, aisle: s.aisle, source: SUPPLY_SOURCES[s.kind] })),
    ],
    pantry: products.filter((s) => s.kind === "placard").map((s) => ({ name: s.name, have: s.have, aisle: s.aisle })),
  };
}

export async function getChecks(menuId: string) {
  const db = await getDb();
  return db.select({ key: shoppingChecks.itemKey, quantity: shoppingChecks.quantity }).from(shoppingChecks).where(eq(shoppingChecks.menuId, menuId));
}

export async function getMyMenus(personId: string) {
  const db = await getDb();
  return db.select({ id: menus.id, name: menus.name, startDate: menus.startDate, endDate: menus.endDate, createdBy: menus.createdBy, creator: people.name })
    .from(menuMembers).innerJoin(menus, eq(menus.id, menuMembers.menuId)).innerJoin(people, eq(people.id, menus.createdBy))
    .where(eq(menuMembers.personId, personId)).orderBy(desc(menus.startDate));
}

/** Le menu affiché : le dernier choisi, sinon le plus récent. */
export const getCurrentMenu = cache(async (personId: string, currentMenuId: string | null) => {
  const mine = await getMyMenus(personId);
  return mine.find((m) => m.id === currentMenuId) ?? mine[0] ?? null;
});

/** Une recette et ses ingrédients, si la personne peut la voir : la sienne, une favorite, ou une recette d'un de ses menus. */
export async function getRecipe(recipeId: string) {
  const person = await requirePerson();
  if (!isUuid(recipeId)) notFound();
  const db = await getDb();
  const inMyMenus = db.select({ id: slotRecipes.recipeId }).from(slotRecipes)
    .innerJoin(slots, eq(slots.id, slotRecipes.slotId))
    .innerJoin(menuMembers, and(eq(menuMembers.menuId, slots.menuId), eq(menuMembers.personId, person.id)))
    .where(eq(slotRecipes.recipeId, recipes.id));
  const myFavorite = db.select({ id: favorites.recipeId }).from(favorites).where(and(eq(favorites.recipeId, recipes.id), eq(favorites.personId, person.id)));
  const [row] = await db.select({ recipe: recipes, author: people.name }).from(recipes).innerJoin(people, eq(people.id, recipes.authorId))
    .where(and(eq(recipes.id, recipeId), or(eq(recipes.authorId, person.id), exists(inMyMenus), exists(myFavorite))));
  if (!row) notFound();
  const [ingredients, favorite] = await Promise.all([
    db.select().from(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId)).orderBy(asc(recipeIngredients.position)),
    db.select().from(favorites).where(and(eq(favorites.recipeId, recipeId), eq(favorites.personId, person.id))),
  ]);
  return { ...row, ingredients, favorite: favorite.length > 0, isAuthor: row.recipe.authorId === person.id };
}

/** Les recettes qu'on a créées, plus celles des autres mises en favorites. */
export async function getMyRecipes(personId: string) {
  const db = await getDb();
  const fav = alias(favorites, "fav");
  const rows = await db.select({ id: recipes.id, title: recipes.title, servings: recipes.servings, authorId: recipes.authorId, author: people.name, fav: fav.personId })
    .from(recipes).innerJoin(people, eq(people.id, recipes.authorId))
    .leftJoin(fav, and(eq(fav.recipeId, recipes.id), eq(fav.personId, personId)))
    .where(or(eq(recipes.authorId, personId), inArray(recipes.id, db.select({ id: favorites.recipeId }).from(favorites).where(eq(favorites.personId, personId)))))
    .orderBy(desc(recipes.createdAt));
  return rows.map(({ fav, authorId, ...r }) => ({ ...r, favorite: fav !== null, mine: authorId === personId }));
}

/** Un menu par la clé de sa page publique. */
export async function getPublicMenu(token: string) {
  const db = await getDb();
  const [row] = await db.select({ menu: menus, creator: people.name }).from(menus).innerJoin(people, eq(people.id, menus.createdBy)).where(eq(menus.shareToken, token));
  return row ?? null;
}
