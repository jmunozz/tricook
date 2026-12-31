import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { and, count, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { Db } from "./db";
import { loginCodes } from "./db/schema";

const MINUTE = 60_000;
export const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_PER_HOUR = 5;
/** Protège le quota d'envoi si quelqu'un s'amuse avec le formulaire. */
const MAX_PER_DAY = 200;
const WAIT = 30_000;

const hash = (email: string, code: string) => createHash("sha256").update(`${email}:${code}`).digest();

/** Prépare un code à 6 chiffres. Il reste à l'envoyer. */
export async function issueCode(db: Db, email: string, now = new Date()): Promise<{ id: string; code: string } | { error: string }> {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  await db.delete(loginCodes).where(lt(loginCodes.createdAt, ago(24 * 60 * MINUTE)));
  const [[total], recent] = await Promise.all([
    db.select({ n: count() }).from(loginCodes),
    db.select({ at: loginCodes.createdAt }).from(loginCodes).where(and(eq(loginCodes.email, email), gte(loginCodes.createdAt, ago(60 * MINUTE)))).orderBy(desc(loginCodes.createdAt)),
  ]);
  if (recent[0] && recent[0].at > ago(WAIT)) return { error: "Un code vient de partir. Attendez 30 secondes avant d’en demander un autre." };
  if (recent.length >= MAX_PER_HOUR) return { error: "Trop de codes demandés pour cet email. Réessayez dans une heure." };
  if (total!.n >= MAX_PER_DAY) return { error: "La connexion par email est saturée. Réessayez demain, ou continuez avec un pseudo." };
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const [row] = await db.insert(loginCodes).values({ email, codeHash: hash(email, code).toString("hex"), createdAt: now }).returning({ id: loginCodes.id });
  return { id: row!.id, code };
}

/** Vérifie un code. `consume: false` le laisse utilisable, le temps de demander un pseudo ou une confirmation. */
export async function checkCode(db: Db, email: string, code: string, { consume = true, now = new Date() } = {}): Promise<{ ok: true } | { error: string }> {
  const expired = { error: "Ce code n’est plus valable. Demandez-en un nouveau." };
  const [last] = await db.select().from(loginCodes).where(eq(loginCodes.email, email)).orderBy(desc(loginCodes.createdAt)).limit(1);
  if (!last || last.usedAt || last.createdAt < new Date(now.getTime() - CODE_MINUTES * MINUTE)) return expired;

  // L'essai est compté avant la comparaison : des essais simultanés ne contournent pas la limite.
  const [tried] = await db.update(loginCodes).set({ attempts: sql`${loginCodes.attempts} + 1` })
    .where(and(eq(loginCodes.id, last.id), lt(loginCodes.attempts, MAX_ATTEMPTS))).returning({ id: loginCodes.id });
  if (!tried) return expired;
  if (!timingSafeEqual(hash(email, code), Buffer.from(last.codeHash, "hex"))) return { error: "Ce code ne correspond pas. Vérifiez les 6 chiffres." };

  if (consume) {
    const [used] = await db.update(loginCodes).set({ usedAt: now }).where(and(eq(loginCodes.id, last.id), isNull(loginCodes.usedAt))).returning({ id: loginCodes.id });
    if (!used) return expired;
  } else {
    // Un bon code redemandé plus tard n'est pas un essai raté.
    await db.update(loginCodes).set({ attempts: sql`${loginCodes.attempts} - 1` }).where(eq(loginCodes.id, last.id));
  }
  return { ok: true };
}

/** L'email n'est pas parti : ce code ne compte pas, on peut réessayer aussitôt. */
export async function dropCode(db: Db, id: string): Promise<void> {
  await db.delete(loginCodes).where(eq(loginCodes.id, id));
}
