"use client";
import { useState, useTransition } from "react";
import { renamePerson } from "@/lib/actions";
import { attempt } from "@/lib/attempt";

export function Rename({ name }: { name: string }) {
  const [value, setValue] = useState(name);
  const [state, setState] = useState<{ saved?: boolean; error?: string }>({});
  const [pending, start] = useTransition();
  return (
    <form className="champ" onSubmit={(e) => { e.preventDefault(); start(async () => { const error = await attempt(() => renamePerson(value)); setState(error ? { error } : { saved: true }); }); }}>
      <label htmlFor="prenom">Prénom</label>
      <div className="rang" style={{ gap: 8 }}>
        <input className="saisie plein" id="prenom" autoComplete="given-name" maxLength={40} value={value} onChange={(e) => { setValue(e.target.value); setState({}); }} />
        <button className="btn compact" style={{ minHeight: 48 }} disabled={pending}>{state.saved ? "Enregistré" : "Enregistrer"}</button>
      </div>
      {state.error && <p className="erreur" role="alert">{state.error}</p>}
    </form>
  );
}
