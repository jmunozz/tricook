/** Minuscules, sans accents ni ponctuation : pour comparer, jamais pour afficher. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Clé d'un ingrédient : « Pommes de terre » et « pomme de terre » donnent la même. */
export function ingredientKey(name: string): string {
  return normalize(name)
    .split(" ")
    .map((w) => (w.length > 3 && !w.endsWith("ss") ? w.replace(/[sx]$/, "") : w))
    .join(" ");
}

export const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
