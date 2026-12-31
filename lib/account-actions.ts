"use server";
import { eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Result } from "./actions";
import { getDb } from "./db";
import { menuMembers, menus, people } from "./db/schema";
import { capitalize } from "./domain/text";
import { canSendEmail, sendEmail } from "./email";
import { checkCode, CODE_MINUTES, dropCode, issueCode } from "./login-codes";
import { mergePeople } from "./merge-people";
import { collaboratePath, collaborateToken, safeNext, withNext } from "./next-path";
import { getMyMenus, getMyRecipes, getPublicMenu } from "./queries";
import { endSession, getPerson, requirePerson, startSession } from "./session";

const pseudo = z.string().trim().min(1).max(40);
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const MISSING = "Choisissez un pseudo.";

/** Une fois identifié : rejoindre le menu d'où l'on vient, ou reprendre où l'on en était. */
async function continueTo(next: string, personId: string): Promise<never> {
  const token = collaborateToken(next);
  if (!token) redirect(next);
  const found = await getPublicMenu(token);
  if (!found) redirect("/");
  const db = await getDb();
  await db.insert(menuMembers).values({ menuId: found.menu.id, personId }).onConflictDoNothing();
  await db.update(people).set({ currentMenuId: found.menu.id }).where(eq(people.id, personId));
  redirect(`/m/${found.menu.id}`);
}

/** Le plus simple : un pseudo, gardé par ce navigateur. */
export async function choosePseudo(next: string, _: Result, form: FormData): Promise<Result> {
  const destination = safeNext(next);
  const known = await getPerson();
  if (known) return continueTo(destination, known.id);
  const name = pseudo.safeParse(form.get("pseudo"));
  if (!name.success) return { error: MISSING };
  const [person] = await (await getDb()).insert(people).values({ name: name.data }).returning({ id: people.id });
  await startSession(person!.id);
  return continueTo(destination, person!.id);
}

export async function sendCode(address: string): Promise<Result> {
  const to = email.safeParse(address);
  if (!to.success) return { error: "Cet email n’a pas l’air complet." };
  if (!canSendEmail()) return { error: "La connexion par email n’est pas encore ouverte." };
  const db = await getDb();
  const issued = await issueCode(db, to.data);
  if ("error" in issued) return { error: issued.error };
  const sent = await sendEmail({
    to: to.data,
    subject: `${issued.code} : votre code LeMenu`,
    text: `Votre code de connexion à LeMenu : ${issued.code}\n\nIl est valable ${CODE_MINUTES} minutes. Si vous n’avez rien demandé, ignorez cet email.`,
  });
  if (sent) return;
  await dropCode(db, issued.id);
  return { error: "L’email n’est pas parti. Réessayez dans un instant, ou continuez avec un pseudo." };
}

/** Ce qui a été fait sur ce navigateur avec un pseudo, et qui rejoindrait le compte. */
export type ToAdd = { pseudo: string; menus: string[]; recipes: number };
type SignInAnswer = { error: string } | { needsPseudo: string } | { toAdd: ToAdd } | void;

/**
 * Vérifie le code et connecte. Avant cela, s'il le faut : un nouvel email sans pseudo en demande un,
 * et on ne rattache jamais des menus ou des recettes au compte sans l'accord de la personne.
 */
export async function signInWithCode(next: string, input: { email: string; code: string; pseudo?: string; confirmed?: boolean }): Promise<SignInAnswer> {
  const address = email.safeParse(input.email);
  const code = input.code.replace(/\D/g, "");
  if (!address.success || code.length !== 6) return { error: "Le code contient 6 chiffres." };
  const db = await getDb();
  const [account] = await db.select().from(people).where(eq(people.email, address.data));
  const known = await getPerson();
  const guest = known && !known.email ? known : null;

  const name = pseudo.safeParse(input.pseudo ?? "");
  const missing = !account && !guest && !name.success;
  const toAdd = guest && !input.confirmed ? await whatToAdd(guest) : null;
  const checked = await checkCode(db, address.data, code, { consume: !missing && !toAdd });
  if ("error" in checked) return { error: checked.error };
  if (toAdd) return { toAdd };
  if (missing) return input.pseudo === undefined ? { needsPseudo: suggest(address.data) } : { error: MISSING };

  let personId: string;
  if (account) {
    personId = account.id;
    if (guest) await mergePeople(db, guest.id, account.id);
  } else if (guest) {
    personId = guest.id;
    await db.update(people).set({ email: address.data }).where(eq(people.id, guest.id));
  } else {
    const [created] = await db.insert(people).values({ name: name.data!, email: address.data }).returning({ id: people.id });
    personId = created!.id;
  }
  await startSession(personId);
  return continueTo(safeNext(next), personId);
}

async function whatToAdd(guest: { id: string; name: string }): Promise<ToAdd | null> {
  const [mine, recipes] = await Promise.all([getMyMenus(guest.id), getMyRecipes(guest.id)]);
  return mine.length + recipes.length > 0 ? { pseudo: guest.name, menus: mine.map((m) => m.name), recipes: recipes.length } : null;
}

/** « jordan.munoz@… » → « Jordan » */
const suggest = (address: string) => capitalize(address.split("@")[0]!.split(/[^\p{L}]/u)[0] ?? "").slice(0, 40);

export async function signOut(): Promise<void> {
  await endSession();
  redirect("/identification");
}

export async function rename(value: string): Promise<Result> {
  const name = pseudo.safeParse(value);
  if (!name.success) return { error: MISSING };
  const person = await requirePerson();
  const db = await getDb();
  await db.update(people).set({ name: name.data }).where(eq(people.id, person.id));
  // Le pseudo s'affiche à côté des recettes chez les autres.
  await db.update(menus).set({ revision: sql`${menus.revision} + 1` }).where(sql`${menus.id} in (select ${menuMembers.menuId} from ${menuMembers} where ${menuMembers.personId} = ${person.id})`);
  refresh();
}

/** Lien sous la page publique d'un menu. */
export async function collaborate(token: string): Promise<void> {
  const path = collaboratePath(token);
  const person = await getPerson();
  if (!person) redirect(withNext("/identification", path));
  await continueTo(path, person.id);
}
