"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "./db";
import { favorites, menuMembers, menus, people, recipeIngredients, recipes, shoppingChecks, slotRecipes, slots, supplies } from "./db/schema";
import { AISLES, guessAisle } from "./domain/aisles";
import { COURSES } from "./domain/courses";
import { daysBetween, isDate, MOMENTS, type Moment } from "./domain/dates";
import { resolveCheck } from "./domain/shopping";
import { UNITS } from "./domain/units";
import { getInvitation, getMenu, getNeeds, getRecipe } from "./queries";
import { newToken, requirePerson, signIn } from "./session";

export type Result = { error: string } | void;

const name = (max: number) => z.string().trim().min(1).max(max);
const uuid = z.uuid();

// — Menus —

const menuInput = z.object({
  person: name(40),
  name: name(80),
  from: z.string().refine(isDate),
  to: z.string().refine(isDate),
  people: z.number().int().min(1).max(100),
  /** Repas prévus, en « AAAA-MM-JJ-midi ». */
  slots: z.array(z.string()).max(62),
});
export type MenuInput = z.input<typeof menuInput>;

function readMenu(input: MenuInput) {
  const parsed = menuInput.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const messages: Record<string, string> = { person: "Indiquez votre prénom.", name: "Donnez un nom au menu.", from: "Choisissez la date de début.", to: "Choisissez la date de fin.", people: "Indiquez entre 1 et 100 personnes." };
    return { error: messages[String(field)] ?? "Vérifiez les champs." };
  }
  const m = parsed.data;
  if (m.to < m.from) return { error: "La date de fin est avant la date de début." };
  const days = daysBetween(m.from, m.to);
  if (days.at(-1) !== m.to) return { error: "Un menu couvre 31 jours au maximum." };
  const wanted = days.flatMap((date) => MOMENTS.map((moment) => ({ date, moment }))).filter((s) => m.slots.includes(`${s.date}-${s.moment}`));
  if (wanted.length === 0) return { error: "Gardez au moins un repas." };
  return { menu: m, wanted };
}

export async function createMenu(input: MenuInput): Promise<Result> {
  const read = readMenu(input);
  if ("error" in read) return { error: read.error! };
  const person = await signIn(read.menu.person);
  const db = await getDb();
  const id = await db.transaction(async (tx) => {
    const { menu: m, wanted } = read;
    const [menu] = await tx.insert(menus).values({ name: m.name, startDate: m.from, endDate: m.to, peopleCount: m.people, inviteToken: newToken(18), createdBy: person.id }).returning({ id: menus.id });
    await tx.insert(menuMembers).values({ menuId: menu!.id, personId: person.id });
    await tx.insert(slots).values(wanted.map((s) => ({ ...s, menuId: menu!.id })));
    await tx.update(people).set({ currentMenuId: menu!.id }).where(eq(people.id, person.id));
    return menu!.id;
  });
  redirect(`/m/${id}/cree`);
}

export async function updateMenu(menuId: string, input: MenuInput): Promise<Result> {
  const { isCreator } = await getMenu(menuId);
  if (!isCreator) return { error: "Seule la personne qui a créé le menu peut le modifier." };
  const read = readMenu(input);
  if ("error" in read) return { error: read.error! };
  const { menu: m, wanted } = read;
  await signIn(m.person);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.update(menus).set({ name: m.name, startDate: m.from, endDate: m.to, peopleCount: m.people }).where(eq(menus.id, menuId));
    const key = (s: { date: string; moment: Moment }) => `${s.date}-${s.moment}`;
    const existing = await tx.select().from(slots).where(eq(slots.menuId, menuId));
    const keep = new Set(wanted.map(key));
    const gone = existing.filter((s) => !keep.has(key(s))).map((s) => s.id);
    if (gone.length) await tx.delete(slots).where(inArray(slots.id, gone));
    const have = new Set(existing.map(key));
    const added = wanted.filter((s) => !have.has(key(s)));
    if (added.length) await tx.insert(slots).values(added.map((s) => ({ ...s, menuId })));
  });
  revalidatePath(`/m/${menuId}`, "layout");
  redirect(`/m/${menuId}`);
}

export async function joinMenu(token: string, _: Result, form: FormData): Promise<Result> {
  const parsed = name(40).safeParse(form.get("prenom"));
  if (!parsed.success) return { error: "Indiquez votre prénom." };
  const invitation = await getInvitation(token);
  if (!invitation) return { error: "Ce lien n'est plus valable." };
  const person = await signIn(parsed.data);
  const db = await getDb();
  await db.insert(menuMembers).values({ menuId: invitation.menu.id, personId: person.id }).onConflictDoNothing();
  await db.update(people).set({ currentMenuId: invitation.menu.id }).where(eq(people.id, person.id));
  redirect(`/m/${invitation.menu.id}`);
}

export async function showMenu(menuId: string): Promise<void> {
  const { person } = await getMenu(menuId);
  const db = await getDb();
  await db.update(people).set({ currentMenuId: menuId }).where(eq(people.id, person.id));
  redirect(`/m/${menuId}`);
}

export async function renamePerson(value: string): Promise<Result> {
  const parsed = name(40).safeParse(value);
  if (!parsed.success) return { error: "Indiquez votre prénom." };
  await requirePerson();
  await signIn(parsed.data);
  refresh();
}

// — Recettes —

const recipeInput = z.object({
  title: name(120),
  course: z.enum(COURSES),
  servings: z.number().int().min(1).max(100),
  ingredients: z.array(z.object({ name: z.string().trim().max(120), quantity: z.number().positive().max(1_000_000).nullable(), unit: z.enum(UNITS), aisle: z.enum(AISLES).nullable() })).max(100),
  tools: z.array(z.string().trim().max(80)).max(30),
  steps: z.array(z.string().trim().max(2000)).max(60),
  sourceUrl: z.string().max(2000).regex(/^https?:\/\//).nullable(),
});
export type RecipeInput = z.input<typeof recipeInput>;

function readRecipe(input: RecipeInput) {
  const parsed = recipeInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "title" ? "Donnez un nom à la recette." : "Un champ est trop long ou mal rempli." };
  const r = parsed.data;
  const ingredients = r.ingredients.filter((i) => i.name).map((i, position) => ({ ...i, position, aisle: i.aisle ?? guessAisle(i.name) }));
  if (ingredients.length === 0) return { error: "Ajoutez au moins un ingrédient." };
  return { recipe: { title: r.title, course: r.course, servings: r.servings, tools: r.tools.filter(Boolean), steps: r.steps.filter(Boolean), sourceUrl: r.sourceUrl }, ingredients };
}

/** Enregistre une recette vérifiée et, si un créneau est donné, l'ajoute à ce repas. */
export async function createRecipe(target: { menuId: string; slotId: string } | null, input: RecipeInput): Promise<Result> {
  const person = await requirePerson();
  const read = readRecipe(input);
  if ("error" in read) return { error: read.error! };
  if (target && !(await slotInMenu(target.menuId, target.slotId))) return { error: "Ce repas n'existe plus dans le menu." };
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [recipe] = await tx.insert(recipes).values({ ...read.recipe, authorId: person.id }).returning({ id: recipes.id });
    await tx.insert(recipeIngredients).values(read.ingredients.map((i) => ({ ...i, recipeId: recipe!.id })));
    if (target) await tx.insert(slotRecipes).values({ slotId: target.slotId, recipeId: recipe!.id, proposedBy: person.id });
  });
  if (target) revalidatePath(`/m/${target.menuId}`, "layout");
  revalidatePath("/recettes");
  redirect(target ? `/m/${target.menuId}/c/${target.slotId}` : "/recettes");
}

export async function updateRecipe(recipeId: string, backTo: string, input: RecipeInput): Promise<Result> {
  const { isAuthor, recipe: current } = await getRecipe(recipeId);
  if (!isAuthor) return { error: "Seule la personne qui a créé la recette peut la modifier." };
  const read = readRecipe({ ...input, sourceUrl: current.sourceUrl });
  if ("error" in read) return { error: read.error! };
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.update(recipes).set(read.recipe).where(eq(recipes.id, recipeId));
    await tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId));
    await tx.insert(recipeIngredients).values(read.ingredients.map((i) => ({ ...i, recipeId })));
  });
  revalidatePath("/", "layout");
  redirect(/^\/(m|recettes)\/[\w/-]*$/.test(backTo) ? backTo : `/recettes/${recipeId}`);
}

async function slotInMenu(menuId: string, slotId: string): Promise<boolean> {
  await getMenu(menuId);
  if (!uuid.safeParse(slotId).success) return false;
  const db = await getDb();
  const [slot] = await db.select({ id: slots.id }).from(slots).where(and(eq(slots.id, slotId), eq(slots.menuId, menuId)));
  return Boolean(slot);
}

/** Ajoute une recette déjà enregistrée à un repas. */
export async function addToSlot(menuId: string, slotId: string, recipeId: string): Promise<Result> {
  const person = await requirePerson();
  if (!(await slotInMenu(menuId, slotId))) return { error: "Ce repas n'existe plus dans le menu." };
  await getRecipe(recipeId);
  const db = await getDb();
  await db.insert(slotRecipes).values({ slotId, recipeId, proposedBy: person.id }).onConflictDoNothing();
  revalidatePath(`/m/${menuId}`, "layout");
  redirect(`/m/${menuId}/c/${slotId}`);
}

export async function removeFromSlot(menuId: string, slotId: string, recipeId: string): Promise<Result> {
  const { person, isCreator } = await getMenu(menuId);
  if (!(await slotInMenu(menuId, slotId))) return { error: "Ce repas n'existe plus dans le menu." };
  const db = await getDb();
  const mine = isCreator ? undefined : eq(slotRecipes.proposedBy, person.id);
  await db.delete(slotRecipes).where(and(eq(slotRecipes.slotId, slotId), eq(slotRecipes.recipeId, uuid.parse(recipeId)), mine));
  revalidatePath(`/m/${menuId}`, "layout");
}

export async function setFavorite(recipeId: string, favorite: boolean): Promise<void> {
  const person = await requirePerson();
  await getRecipe(recipeId);
  const db = await getDb();
  if (favorite) await db.insert(favorites).values({ personId: person.id, recipeId }).onConflictDoNothing();
  else await db.delete(favorites).where(and(eq(favorites.personId, person.id), eq(favorites.recipeId, recipeId)));
  revalidatePath("/recettes");
}

// — Courses et produits du séjour —

export async function checkItem(menuId: string, itemKey: string, checked: boolean): Promise<void> {
  const { menu } = await getMenu(menuId);
  const { needs, pantry } = await getNeeds(menuId, menu.peopleCount);
  const resolved = resolveCheck(needs, pantry, itemKey, checked);
  if (resolved) {
    const db = await getDb();
    if (resolved.check) {
      const { key, quantity } = resolved.check;
      await db.insert(shoppingChecks).values({ menuId, itemKey: key, quantity }).onConflictDoUpdate({ target: [shoppingChecks.menuId, shoppingChecks.itemKey], set: { quantity } });
    } else {
      await db.delete(shoppingChecks).where(and(eq(shoppingChecks.menuId, menuId), eq(shoppingChecks.itemKey, resolved.key)));
    }
  }
  revalidatePath(`/m/${menuId}/courses`);
}

const supplyInput = z.object({
  id: uuid,
  kind: z.enum(["petit-dejeuner", "apero", "placard"]),
  name: z.string().trim().max(120),
  quantity: z.number().positive().max(1_000_000).nullable(),
  unit: z.enum(UNITS),
  have: z.boolean(),
});
export type SupplyInput = z.infer<typeof supplyInput>;

export async function saveSupply(menuId: string, input: SupplyInput): Promise<void> {
  await getMenu(menuId);
  const s = supplyInput.parse(input);
  const values = { ...s, aisle: guessAisle(s.name) };
  const db = await getDb();
  await db.insert(supplies).values({ ...values, menuId, createdAt: sql`clock_timestamp()` }).onConflictDoUpdate({
    target: supplies.id,
    set: { name: values.name, quantity: values.quantity, unit: values.unit, have: values.have, aisle: values.aisle },
    setWhere: eq(supplies.menuId, menuId),
  });
  revalidatePath(`/m/${menuId}`, "layout");
}

export async function deleteSupply(menuId: string, id: string): Promise<void> {
  await getMenu(menuId);
  const db = await getDb();
  await db.delete(supplies).where(and(eq(supplies.id, uuid.parse(id)), eq(supplies.menuId, menuId)));
  revalidatePath(`/m/${menuId}`, "layout");
}
