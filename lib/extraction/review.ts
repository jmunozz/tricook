import type { Course } from "../domain/courses";
import { ingredientKey, normalize } from "../domain/text";
import { DEFAULT_SERVINGS, type DraftIngredient, type RecipeDraft } from "./draft";
import type { RawExtraction } from "./schema";

/** Produits pour lesquels l'absence de quantité est normale. */
const TO_TASTE = /^(sel|fleur de sel|gros sel|poivre|epice|herbe|piment|paprika|cumin|muscade|noix de muscade|cannelle|curry|thym|laurier|persil|coriandre|basilic)\b/;

/** Au-delà, par personne, on demande une relecture : c'est souvent un zéro en trop ou une unité mal lue. */
const MAX_PER_PERSON = { g: 1200, ml: 1500, piece: 6 } as const;

/** Part des mots de l'extrait qu'on retrouve bien dans la source. */
export function quoteOverlap(quote: string, source: Set<string>): number {
  const words = normalize(quote).split(" ").filter(Boolean);
  return words.length ? words.filter((w) => source.has(w)).length / words.length : 0;
}

/**
 * Relit la réponse de l'IA avec des règles fixes. Les doutes de l'IA sont gardés ; on en ajoute
 * quand elle ne s'est pas signalée elle-même : passage introuvable, quantité absente ou démesurée.
 */
export function toDraft(raw: RawExtraction, options: { sourceText?: string; sourceUrl?: string | null; course?: Course }): RecipeDraft {
  const source = options.sourceText === undefined ? null : new Set(normalize(options.sourceText).split(" "));
  const read = Math.round(raw.personnes ?? 0);
  const known = read >= 1 && read <= 100;
  const servings = known ? read : DEFAULT_SERVINGS;
  const doubts = raw.doutes.map((d) => d.trim()).filter(Boolean);
  if (!known) doubts.unshift(`Le nombre de personnes n'est pas indiqué : on a supposé ${servings}.`);
  if (raw.etapes.length === 0) doubts.push("On n'a pas trouvé d'étapes de préparation.");

  const seen = new Map<string, DraftIngredient>();
  const ingredients: DraftIngredient[] = [];
  for (const i of raw.ingredients) {
    const name = i.nom.trim();
    if (!name) continue;
    const quantity = i.quantite !== null && Number.isFinite(i.quantite) && i.quantite > 0 ? Math.round(i.quantite * 100) / 100 : null;
    let doubt = i.doute?.trim() || null;
    if (!doubt && source && quoteOverlap(i.extrait, source) < 0.6) doubt = "On ne retrouve pas cet ingrédient dans la source.";
    if (!doubt && quantity === null && !TO_TASTE.test(normalize(name))) doubt = "Quantité non indiquée.";
    if (!doubt && quantity !== null && quantity > MAX_PER_PERSON[i.unite] * servings) doubt = "Cette quantité paraît très grande.";

    // Même ingrédient, même unité : une seule ligne.
    const key = `${ingredientKey(name)}|${i.unite}`;
    const twin = seen.get(key);
    if (twin) {
      if (quantity !== null) twin.quantity = Math.round(((twin.quantity ?? 0) + quantity) * 100) / 100;
      if (i.extrait.trim() && !twin.quote.includes(i.extrait.trim())) twin.quote += ` + ${i.extrait.trim()}`;
      twin.doubt ??= doubt;
      continue;
    }
    const item: DraftIngredient = { name, quantity, unit: i.unite, aisle: i.rayon, quote: i.extrait.trim().slice(0, 200), doubt };
    seen.set(key, item);
    ingredients.push(item);
  }

  return {
    title: raw.titre.trim().slice(0, 120),
    course: options.course ?? raw.type,
    servings,
    ingredients,
    tools: [...new Set(raw.ustensiles.map((t) => t.trim()).filter(Boolean))].slice(0, 12),
    steps: raw.etapes.map((e) => e.trim()).filter(Boolean),
    doubts,
    sourceUrl: options.sourceUrl ?? null,
  };
}
