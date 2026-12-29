"use client";
import { INPUT_UNITS, UNIT_LABELS, type InputUnit } from "@/lib/domain/units";
import { Icon } from "./icon";

export function Quantity({ name, quantity, unit, doubtful = false, onChange }: { name: string; quantity: string; unit: InputUnit; doubtful?: boolean; onChange: (change: { quantity?: string; unit?: InputUnit }) => void }) {
  return (
    <span className={doubtful ? "quantite douteux" : "quantite"}>
      <input inputMode="decimal" aria-label={`Quantité de ${name || "ce produit"}`} value={quantity} onChange={(e) => onChange({ quantity: e.target.value })} />
      <span>
        <select aria-label={`Unité de ${name || "ce produit"}`} value={unit} onChange={(e) => onChange({ unit: e.target.value as InputUnit })}>
          {INPUT_UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
        </select>
        <Icon name="bas" size={14} />
      </span>
    </span>
  );
}
