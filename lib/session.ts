import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";
import { people, sessions } from "./db/schema";
import { safeNext, withNext } from "./next-path";
import { PATH_HEADER, SESSION_COOKIE, sessionCookieOptions } from "./session-cookie";

export type Person = typeof people.$inferSelect;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

/** La personne reconnue sur ce navigateur, par son pseudo ou par son email ; sinon null. */
export const getPerson = cache(async (): Promise<Person | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db.select({ person: people }).from(sessions).innerJoin(people, eq(people.id, sessions.personId)).where(eq(sessions.tokenHash, hash(token)));
  return row?.person ?? null;
});

/** Rien ne se fait sans être identifié : on demande un pseudo ou une connexion, puis on revient à la page voulue. */
export async function requirePerson(): Promise<Person> {
  const person = await getPerson();
  if (person) return person;
  redirect(withNext("/identification", safeNext((await headers()).get(PATH_HEADER))));
}

/** Ouvre une session neuve sur ce navigateur. À appeler depuis une action. */
export async function startSession(personId: string): Promise<void> {
  const db = await getDb();
  const jar = await cookies();
  const old = jar.get(SESSION_COOKIE)?.value;
  const token = newToken();
  await db.insert(sessions).values({ tokenHash: hash(token), personId });
  if (old) await db.delete(sessions).where(eq(sessions.tokenHash, hash(old)));
  jar.set(SESSION_COOKIE, token, sessionCookieOptions);
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await (await getDb()).delete(sessions).where(eq(sessions.tokenHash, hash(token)));
  jar.delete(SESSION_COOKIE);
}
