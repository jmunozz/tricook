"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { removeFromSlot } from "@/lib/actions";
import { attempt } from "@/lib/attempt";
import { COURSE_LABELS, type Course } from "@/lib/domain/courses";
import { Icon } from "./icon";

type Item = { id: string; title: string; course: Course; by: string; removable: boolean };

export function SlotRecipes({ menuId, slotId, recipes }: { menuId: string; slotId: string; recipes: Item[] }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="lignes">
      {recipes.map((r) => (
        <div key={r.id} className="pile" style={{ padding: "6px 0" }}>
          <Link className="repas" href={`/m/${menuId}/c/${slotId}/r/${r.id}`}>
            <span className="plein pile g4">
              <span className="nom">{r.title}</span>
              <span className="rang note" style={{ gap: 8 }}><span className="badge">{COURSE_LABELS[r.course]}</span>par {r.by}</span>
            </span>
            <Icon name="suivant" />
          </Link>
          {r.removable && asking !== r.id && <button type="button" className="lien gris" style={{ alignSelf: "flex-start" }} aria-label={`Retirer ${r.title}`} onClick={() => setAsking(r.id)}><Icon name="corbeille" size={16} />Retirer</button>}
          {asking === r.id && (
            <div className="pile g12" style={{ padding: "10px 0" }} role="group" aria-label={`Retirer ${r.title}`}>
              <p className="aide">Retirer cette recette du menu ? Les courses seront recalculées. {r.by} la garde dans ses recettes.</p>
              <div className="deux">
                <button type="button" className="btn" autoFocus onClick={() => setAsking(null)}>Garder</button>
                <button type="button" className="btn principal" disabled={pending} onClick={() => start(async () => { const failure = await attempt(() => removeFromSlot(menuId, slotId, r.id)); setError(failure ?? ""); if (!failure) setAsking(null); })}>Retirer</button>
              </div>
              {error && <p className="erreur" role="alert">{error}</p>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
