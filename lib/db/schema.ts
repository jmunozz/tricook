import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { Aisle } from "../domain/aisles";
import type { Course } from "../domain/courses";
import type { Moment } from "../domain/dates";
import type { Unit } from "../domain/units";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const people = pgTable("people", {
  id: id(),
  name: text("name").notNull(),
  /** Présent quand la personne s'est connectée. Sans email, elle n'est connue que de ce navigateur. */
  email: text("email").unique(),
  /** Menu affiché quand on ouvre l'app. */
  currentMenuId: uuid("current_menu_id"),
  createdAt: createdAt(),
});

/** Un appareil = une session. On ne garde que l'empreinte du jeton. */
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const menus = pgTable("menus", {
  id: id(),
  name: text("name").notNull(),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }).notNull(),
  peopleCount: integer("people_count").notNull(),
  /** Clé de la page publique. */
  shareToken: text("invite_token").notNull().unique(),
  /** Augmente à chaque changement : les autres appareils savent quand recharger. */
  revision: integer("revision").notNull().default(0),
  createdBy: uuid("created_by").notNull().references(() => people.id),
  createdAt: createdAt(),
});

export const menuMembers = pgTable(
  "menu_members",
  {
    menuId: uuid("menu_id").notNull().references(() => menus.id, { onDelete: "cascade" }),
    personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.menuId, t.personId] }), index().on(t.personId)],
);

/** Un repas à prévoir. Pas de ligne = pas de repas à ce moment-là. */
export const slots = pgTable(
  "slots",
  {
    id: id(),
    menuId: uuid("menu_id").notNull().references(() => menus.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    moment: text("moment").$type<Moment>().notNull(),
  },
  (t) => [unique().on(t.menuId, t.date, t.moment)],
);

export const recipes = pgTable(
  "recipes",
  {
    id: id(),
    authorId: uuid("author_id").notNull().references(() => people.id),
    title: text("title").notNull(),
    course: text("course").$type<Course>().notNull(),
    /** Nombre de personnes pour lequel les quantités sont enregistrées. */
    servings: integer("servings").notNull(),
    tools: jsonb("tools").$type<string[]>().notNull().default([]),
    steps: jsonb("steps").$type<string[]>().notNull().default([]),
    sourceUrl: text("source_url"),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.authorId)],
);

export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    id: id(),
    recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    quantity: doublePrecision("quantity"),
    unit: text("unit").$type<Unit>().notNull(),
    aisle: text("aisle").$type<Aisle>().notNull(),
  },
  (t) => [index().on(t.recipeId)],
);

export const slotRecipes = pgTable(
  "slot_recipes",
  {
    slotId: uuid("slot_id").notNull().references(() => slots.id, { onDelete: "cascade" }),
    recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
    proposedBy: uuid("proposed_by").notNull().references(() => people.id),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.slotId, t.recipeId] }), index().on(t.recipeId)],
);

export const favorites = pgTable(
  "favorites",
  {
    personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    recipeId: uuid("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.personId, t.recipeId] })],
);

export type SupplyKind = "petit-dejeuner" | "apero" | "placard";

/** Produits pour tout le séjour, hors recettes. */
export const supplies = pgTable(
  "supplies",
  {
    id: uuid("id").primaryKey(),
    menuId: uuid("menu_id").notNull().references(() => menus.id, { onDelete: "cascade" }),
    kind: text("kind").$type<SupplyKind>().notNull(),
    name: text("name").notNull(),
    quantity: doublePrecision("quantity"),
    unit: text("unit").$type<Unit>().notNull().default("piece"),
    /** Placard seulement : on en a déjà. */
    have: boolean("have").notNull().default(false),
    aisle: text("aisle").$type<Aisle>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.menuId)],
);

export const shoppingChecks = pgTable(
  "shopping_checks",
  {
    menuId: uuid("menu_id").notNull().references(() => menus.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    quantity: doublePrecision("quantity"),
  },
  (t) => [primaryKey({ columns: [t.menuId, t.itemKey] })],
);

/** Codes de connexion envoyés par email. Seul le dernier d'une adresse est valable, une seule fois. */
export const loginCodes = pgTable(
  "login_codes",
  {
    id: id(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.email, t.createdAt)],
);

/** Journal des lectures par l'IA : sert au plafond quotidien et au suivi du coût. Aucun contenu gardé. */
export const extractions = pgTable(
  "extractions",
  {
    id: id(),
    personId: uuid("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    model: text("model").notNull(),
    outcome: text("outcome").notNull().default("en cours"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.createdAt)],
);
