"use client";
import Link from "next/link";
import { useState } from "react";
import { people } from "@/lib/domain/courses";
import { Favorite } from "./favorite";
import { Icon } from "./icon";

type Item = { id: string; title: string; servings: number; favorite: boolean; mine: boolean; author: string };

export function MyRecipes({ recipes, canAdd }: { recipes: Item[]; canAdd: boolean }) {
  const [only, setOnly] = useState(false);
  const shown = recipes.filter((r) => !only || r.favorite);
  const n = shown.length;
  return (
    <>
      <div className="rang" style={{ justifyContent: "space-between" }}>
        <p className="aide" aria-live="polite">{n} {only ? "favorite" : "recette"}{n > 1 ? "s" : ""}</p>
        <button type="button" className="choix" aria-pressed={only} onClick={() => setOnly(!only)}><Icon name="coeur" size={16} filled={only} />Favorites uniquement</button>
      </div>
      {n === 0 && <p className="aide centre">Aucune favorite. Touchez le cœur d’une recette pour la retrouver ici.</p>}
      <div className="lignes">
        {shown.map((r) => (
          <div key={r.id} className="pile" style={{ padding: "12px 0 6px" }}>
            <Link href={`/recettes/${r.id}`} className="pile g2" style={{ color: "var(--encre)", textDecoration: "none" }}>
              <span className="nom">{r.title}</span><span className="note">{people(r.servings)}{r.mine ? "" : `, par ${r.author}`}</span>
            </Link>
            <div className="rang" style={{ justifyContent: "space-between" }}>
              {canAdd ? <Link className="lien" href={`/recettes/${r.id}/ajouter`}><Icon name="plus" size={16} />Ajouter au menu</Link> : <span />}
              <Favorite id={r.id} title={r.title} favorite={r.favorite} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
