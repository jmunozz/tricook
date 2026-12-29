// Unités d'achat : on stocke seulement g, ml et pièce. Le litre n'existe qu'à la saisie.
export const UNITS = ["g", "ml", "piece"] as const;
export type Unit = (typeof UNITS)[number];

export const INPUT_UNITS = ["g", "ml", "l", "piece"] as const;
export type InputUnit = (typeof INPUT_UNITS)[number];

export const UNIT_LABELS: Record<InputUnit, string> = { g: "g", ml: "ml", l: "l", piece: "pièce" };

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
/** Espaces fines d'Intl remplacées par des espaces insécables ordinaires. */
const fr = (n: number) => number.format(n).replace(/\u202f/g, "\u00a0");

/** « 1,5 », « 1.5 », « 1/2 » → nombre. Renvoie null si la saisie est vide ou illisible. */
export function parseQuantity(text: string): number | null {
  const t = text.trim().replace(/\s/g, "").replace(",", ".");
  if (!t) return null;
  const fraction = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(t);
  const n = fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function toInput(quantity: number | null, unit: Unit): { quantity: string; unit: InputUnit } {
  if (quantity === null) return { quantity: "", unit };
  if (unit === "ml" && quantity >= 1000) return { quantity: plain(quantity / 1000), unit: "l" };
  return { quantity: plain(quantity), unit };
}

const plain = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

export function fromInput(quantity: string, unit: InputUnit): { quantity: number | null; unit: Unit } {
  const n = parseQuantity(quantity);
  if (unit === "l") return { quantity: n === null ? null : n * 1000, unit: "ml" };
  return { quantity: n, unit };
}

/** « 1,2 kg », « 3 l », « 4 pièces ». Sans quantité, renvoie une chaîne vide. */
export function formatQuantity(quantity: number | null, unit: Unit): string {
  if (quantity === null) return "";
  if (unit === "piece") return `${fr(quantity)}\u00a0pièce${quantity >= 2 ? "s" : ""}`;
  if (quantity >= 1000) return `${fr(quantity / 1000)}\u00a0${unit === "g" ? "kg" : "l"}`;
  return `${fr(quantity)}\u00a0${unit}`;
}

/** Pas d'arrondi d'une quantité adaptée : fin pour les petites doses, large pour les grosses. */
function step(quantity: number, unit: Unit): number {
  if (unit === "piece") return 0.5;
  if (quantity < 50) return 1;
  if (quantity < 250) return 5;
  if (quantity < 1000) return 10;
  return 50;
}

/** Adapte une quantité de recette au nombre de personnes à table. */
export function scale(quantity: number | null, unit: Unit, servings: number, people: number): number | null {
  if (quantity === null) return null;
  if (servings === people) return quantity;
  const exact = (quantity * people) / servings;
  const s = step(exact, unit);
  return Math.max(s, Math.round(exact / s) * s);
}

/** Arrondi pour l'achat : jamais moins que le besoin, et des pièces entières. */
export function roundForPurchase(quantity: number, unit: Unit): number {
  const s = unit === "piece" ? 1 : step(quantity, unit);
  return Math.ceil(quantity / s - 1e-6) * s;
}
