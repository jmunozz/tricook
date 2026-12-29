"use client";
import { useState, useTransition } from "react";
import { addToSlot } from "@/lib/actions";
import { attempt } from "@/lib/attempt";
import { Icon } from "./icon";

type Day = { name: string; meals: { id: string; moment: string; recipes: string }[] };

export function ChooseMeal({ menuId, recipeId, days, first }: { menuId: string; recipeId: string; days: Day[]; first: string }) {
  const [slot, setSlot] = useState(first);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form className="pile g18" onSubmit={(e) => { e.preventDefault(); start(async () => { setError((await attempt(() => addToSlot(menuId, slot, recipeId))) ?? ""); }); }}>
      {days.map((d) => (
        <fieldset key={d.name} className="pile g8" style={{ minWidth: 0 }}>
          <legend className="jour" style={{ padding: "0 0 8px" }}>{d.name}</legend>
          {d.meals.map((m) => (
            <label key={m.id} className="radio"><input type="radio" className="case" name="repas" checked={m.id === slot} onChange={() => setSlot(m.id)} /><b>{m.moment}</b><span className="note">{m.recipes || "À choisir"}</span></label>
          ))}
        </fieldset>
      ))}
      {error && <p className="erreur" role="alert">{error}</p>}
      <button className="btn principal" disabled={pending}><Icon name="plus" />Ajouter à ce repas</button>
    </form>
  );
}
