import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { checkCode, issueCode } from "@/lib/login-codes";
import { mergePeople } from "@/lib/merge-people";
import { collaboratePath, collaborateToken, safeNext, withNext } from "@/lib/next-path";

const { extractions, favorites, loginCodes, menuMembers, menus, people, recipes, sessions, slotRecipes, slots } = schema;
let db: Db;
beforeAll(async () => {
  const local = drizzle(new PGlite(), { schema });
  await migrate(local, { migrationsFolder: "drizzle" });
  db = local as unknown as Db;
});

describe("page à retrouver après l'identification", () => {
  it("n'accepte que les pages de l'app", () => {
    expect(safeNext("/m/ab-12/courses")).toBe("/m/ab-12/courses");
    for (const bad of ["//ailleurs.fr", "https://ailleurs.fr", "/\\ailleurs.fr", "/m/1?x=//a", "/a.b", "javascript:alert(1)", "", undefined, ["/m/1", "/m/2"], "/identification", "/connexion", "/connexion/x"]) expect(safeNext(bad)).toBe("/");
    expect(safeNext("/connexions")).toBe("/connexions");
  });
  it("reconnaît une demande de collaboration", () => {
    const path = collaboratePath("a_B-9");
    expect(safeNext(path)).toBe(path);
    expect(collaborateToken(path)).toBe("a_B-9");
    expect(collaborateToken("/menu/a_B-9")).toBeNull();
    expect(withNext("/connexion", "/")).toBe("/connexion");
    expect(withNext("/connexion", path)).toBe("/connexion?suite=%2Fmenu%2Fa_B-9%2Fcollaborer");
  });
});

describe("codes de connexion", () => {
  const mail = "alix@exemple.fr";
  const start = new Date("2026-12-31T10:00:00Z");
  const at = (seconds: number) => new Date(start.getTime() + seconds * 1000);
  const issue = async (seconds: number, email = mail) => {
    const issued = await issueCode(db, email, at(seconds));
    if ("error" in issued) throw new Error(issued.error);
    return issued.code;
  };
  const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
  beforeEach(async () => { await db.delete(loginCodes); });

  it("sert une seule fois, et n'est jamais gardé en clair", async () => {
    const code = await issue(0);
    expect(code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(await db.select().from(loginCodes))).not.toContain(code);
    expect(await checkCode(db, "autre@exemple.fr", code, { now: at(5) })).toHaveProperty("error");
    expect(await checkCode(db, mail, code, { now: at(5), consume: false })).toEqual({ ok: true });
    expect(await checkCode(db, mail, code, { now: at(6) })).toEqual({ ok: true });
    expect(await checkCode(db, mail, code, { now: at(7) })).toHaveProperty("error");
  });
  it("reste valable après de mauvais essais, le temps de confirmer", async () => {
    const code = await issue(0);
    for (let i = 0; i < 4; i++) await checkCode(db, mail, wrong(code), { now: at(1) });
    expect(await checkCode(db, mail, code, { now: at(2), consume: false })).toEqual({ ok: true });
    expect(await checkCode(db, mail, code, { now: at(3) })).toEqual({ ok: true });
  });
  it("expire au bout de dix minutes, et le suivant remplace le précédent", async () => {
    const first = await issue(0);
    expect(await checkCode(db, mail, first, { now: at(601) })).toHaveProperty("error");
    const second = await issue(60);
    if (first !== second) expect(await checkCode(db, mail, first, { now: at(61) })).toHaveProperty("error");
    expect(await checkCode(db, mail, second, { now: at(62) })).toEqual({ ok: true });
  });
  it("se bloque après cinq essais, même simultanés", async () => {
    const code = await issue(0);
    await Promise.all(Array.from({ length: 8 }, () => checkCode(db, mail, wrong(code), { now: at(1) })));
    expect(await checkCode(db, mail, code, { now: at(2) })).toHaveProperty("error");
  });
  it("limite les envois", async () => {
    await issue(0);
    expect(await issueCode(db, mail, at(10))).toHaveProperty("error");
    for (const s of [40, 80, 120, 160]) await issue(s);
    expect(await issueCode(db, mail, at(200))).toHaveProperty("error");
    await issue(200, "autre@exemple.fr");
    await issue(3700);
  });
});

it("rattache au compte tout ce qui a été fait avec un pseudo", async () => {
  const [guest, account, friend] = await db.insert(people).values([{ name: "Alix (téléphone)" }, { name: "Alix", email: "alix@exemple.fr" }, { name: "Camille" }]).returning();
  const menu = { startDate: "2026-12-23", endDate: "2026-12-23", peopleCount: 4 };
  const [mine, shared] = await db.insert(menus).values([{ ...menu, name: "Noël", shareToken: "t1", createdBy: guest!.id }, { ...menu, name: "Nouvel an", shareToken: "t2", createdBy: friend!.id }]).returning();
  await db.insert(menuMembers).values([{ menuId: mine!.id, personId: guest!.id }, { menuId: shared!.id, personId: guest!.id }, { menuId: shared!.id, personId: account!.id }, { menuId: shared!.id, personId: friend!.id }]);
  await db.update(people).set({ currentMenuId: mine!.id }).where(eq(people.id, guest!.id));
  const [curry] = await db.insert(recipes).values({ title: "Curry", course: "plat", servings: 4, authorId: guest!.id }).returning();
  const [slot] = await db.insert(slots).values({ menuId: mine!.id, date: "2026-12-23", moment: "soir" }).returning();
  await db.insert(slotRecipes).values({ slotId: slot!.id, recipeId: curry!.id, proposedBy: guest!.id });
  await db.insert(favorites).values([{ personId: guest!.id, recipeId: curry!.id }, { personId: account!.id, recipeId: curry!.id }]);
  await db.insert(sessions).values({ tokenHash: "h", personId: guest!.id });
  await db.insert(extractions).values({ personId: guest!.id, source: "texte", model: "m" });

  await mergePeople(db, guest!.id, account!.id);

  expect((await db.select().from(people)).map((p) => p.name).sort()).toEqual(["Alix", "Camille"]);
  expect((await db.select().from(people).where(eq(people.id, account!.id)))[0]!.currentMenuId).toBe(mine!.id);
  expect((await db.select().from(menuMembers)).filter((m) => m.personId === account!.id)).toHaveLength(2);
  expect((await db.select().from(menus).where(eq(menus.id, mine!.id)))[0]).toMatchObject({ createdBy: account!.id, revision: 1 });
  expect((await db.select().from(recipes))[0]!.authorId).toBe(account!.id);
  expect((await db.select().from(slotRecipes))[0]!.proposedBy).toBe(account!.id);
  expect(await db.select().from(favorites)).toHaveLength(1);
  expect((await db.select().from(sessions))[0]!.personId).toBe(account!.id);
});
