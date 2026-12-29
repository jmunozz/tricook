import { AISLES, type Aisle } from "./aisles";
import { ingredientKey } from "./text";
import { formatQuantity, roundForPurchase, type Unit } from "./units";

export type Need = { name: string; quantity: number | null; unit: Unit; aisle: Aisle; source: string };
export type PantryItem = { name: string; have: boolean; aisle: Aisle };
/** Ce qui est déjà dans le chariot, avec la quantité au moment où on l'a coché. */
export type Check = { key: string; quantity: number | null };

export type ShoppingItem = { key: string; label: string; quantity: string; detail: string; checked: boolean };
export type ShoppingList = { aisles: { name: Aisle; items: ShoppingItem[] }[]; total: number; done: number };

type Line = { key: string; label: string; quantity: number | null; unit: Unit; aisle: Aisle; sources: string[] };

/** Suffixe de la ligne « complément » : ce qui manque depuis qu'on a coché. */
const EXTRA = "+";

export function mergeNeeds(needs: Need[], pantry: PantryItem[]): Line[] {
  const owned = new Set(pantry.filter((p) => p.have).map((p) => ingredientKey(p.name)));
  const lines = new Map<string, Line>();

  for (const need of needs) {
    const name = ingredientKey(need.name);
    if (!name || owned.has(name)) continue;
    const key = `${name}|${need.unit}`;
    const line = lines.get(key);
    if (!line) {
      lines.set(key, { key, label: need.name.trim(), quantity: need.quantity, unit: need.unit, aisle: need.aisle, sources: [need.source] });
      continue;
    }
    if (need.quantity !== null) line.quantity = (line.quantity ?? 0) + need.quantity;
    if (!line.sources.includes(need.source)) line.sources.push(need.source);
  }

  // Un besoin sans quantité s'efface si le même produit est déjà demandé avec une quantité.
  for (const line of [...lines.values()]) {
    if (line.quantity !== null) continue;
    const name = line.key.split("|")[0];
    const other = [...lines.values()].find((l) => l !== line && l.quantity !== null && l.key.split("|")[0] === name);
    if (!other) continue;
    for (const s of line.sources) if (!other.sources.includes(s)) other.sources.push(s);
    lines.delete(line.key);
  }

  const known = new Set([...lines.values()].map((l) => l.key.split("|")[0]));
  for (const p of pantry) {
    const name = ingredientKey(p.name);
    if (!name || p.have || known.has(name)) continue;
    known.add(name);
    lines.set(`${name}|piece`, { key: `${name}|piece`, label: p.name.trim(), quantity: null, unit: "piece", aisle: p.aisle, sources: ["Placard"] });
  }

  for (const line of lines.values()) if (line.quantity !== null) line.quantity = roundForPurchase(line.quantity, line.unit);
  return [...lines.values()];
}

export function buildShoppingList(needs: Need[], pantry: PantryItem[], checks: Check[]): ShoppingList {
  const checked = new Map(checks.map((c) => [c.key, c.quantity]));
  const byAisle = new Map<Aisle, ShoppingItem[]>();
  const lines = mergeNeeds(needs, pantry).sort((a, b) => a.label.localeCompare(b.label, "fr"));

  for (const line of lines) {
    const items = byAisle.get(line.aisle) ?? [];
    byAisle.set(line.aisle, items);
    const base = { label: line.label, detail: line.sources.join(", ") };
    const inCart = checked.get(line.key);
    const missing = inCart && line.quantity !== null ? line.quantity - inCart : 0;

    if (inCart && missing > 0) {
      items.push({ ...base, key: line.key, quantity: formatQuantity(inCart, line.unit), checked: true });
      items.push({
        label: line.label,
        key: line.key + EXTRA,
        quantity: `+\u00a0${formatQuantity(missing, line.unit)}`,
        detail: `Complément : ${formatQuantity(inCart, line.unit)} déjà dans le chariot`,
        checked: false,
      });
    } else {
      items.push({ ...base, key: line.key, quantity: formatQuantity(line.quantity, line.unit), checked: checked.has(line.key) });
    }
  }

  const aisles = AISLES.filter((a) => byAisle.has(a)).map((name) => ({ name, items: byAisle.get(name)! }));
  const all = aisles.flatMap((a) => a.items);
  return { aisles, total: all.length, done: all.filter((i) => i.checked).length };
}

/** Effet d'une case cochée ou décochée : la quantité à retenir, ou null pour oublier la ligne. */
export function resolveCheck(needs: Need[], pantry: PantryItem[], itemKey: string, checked: boolean): { key: string; check: Check | null } | null {
  const key = itemKey.endsWith(EXTRA) ? itemKey.slice(0, -1) : itemKey;
  const line = mergeNeeds(needs, pantry).find((l) => l.key === key);
  if (!line) return null;
  return { key, check: checked ? { key, quantity: line.quantity } : null };
}
