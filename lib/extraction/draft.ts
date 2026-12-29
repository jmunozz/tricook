import type { Aisle } from "../domain/aisles";
import type { Course } from "../domain/courses";
import type { Unit } from "../domain/units";

/** Une recette lue, prête à être vérifiée par une personne. */
export type DraftIngredient = {
  name: string;
  quantity: number | null;
  unit: Unit;
  aisle: Aisle | null;
  quote: string;
  /** Pourquoi il faut vérifier cette ligne ; null si tout est clair. */
  doubt: string | null;
};

export type RecipeDraft = {
  title: string;
  course: Course;
  servings: number;
  ingredients: DraftIngredient[];
  tools: string[];
  steps: string[];
  /** Doutes qui portent sur la recette entière. */
  doubts: string[];
  sourceUrl: string | null;
};

export type ExtractionFailure =
  | "lien-invalide"
  | "lien-introuvable"
  | "lien-bloque"
  | "photo-illisible"
  | "sans-recette"
  | "trop-long"
  | "plafond"
  | "indisponible";

export type ExtractionEvent =
  | { type: "etape"; done: 0 | 1 | 2 | 3 }
  | { type: "recette"; draft: RecipeDraft; unreadablePages: number[] }
  | { type: "echec"; reason: ExtractionFailure; unreadablePages?: number[] };

export const MAX_PHOTOS = 4;
export const MAX_TEXT = 20_000;
export const DEFAULT_SERVINGS = 4;

export const emptyDraft = (course: Course): RecipeDraft => ({
  title: "", course, servings: DEFAULT_SERVINGS, tools: [], steps: [""], doubts: [], sourceUrl: null,
  ingredients: [{ name: "", quantity: null, unit: "g", aisle: null, quote: "", doubt: null }],
});
