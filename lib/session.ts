import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";
import { people, sessions } from "./db/schema";
import { SESSION_COOKIE, sessionCookieOptions } from "./session-cookie";

export type Person = typeof people.$inferSelect;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

/** La personne reconnue sur cet appareil, ou null. */
export const getPerson = cache(async (): Promise<Person | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db.select({ person: people }).from(sessions).innerJoin(people, eq(people.id, sessions.personId)).where(eq(sessions.tokenHash, hash(token)));
  return row?.person ?? null;
});

export async function requirePerson(): Promise<Person> {
  return (await getPerson()) ?? redirect("/nouveau");
}

/** Reconnaît la personne, ou la crée : un prénom suffit. À appeler depuis une action. */
export async function signIn(name: string): Promise<Person> {
  const db = await getDb();
  const known = await getPerson();
  if (known) {
    if (known.name === name) return known;
    const [updated] = await db.update(people).set({ name }).where(eq(people.id, known.id)).returning();
    return updated!;
  }
  const token = newToken();
  const person = await db.transaction(async (tx) => {
    const [created] = await tx.insert(people).values({ name }).returning();
    await tx.insert(sessions).values({ tokenHash: hash(token), personId: created!.id });
    return created!;
  });
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions);
  return person;
}
