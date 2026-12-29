"use client";
import { useActionState } from "react";
import { joinMenu, type Result } from "@/lib/actions";

export function JoinForm({ token, name }: { token: string; name: string }) {
  const [state, action, pending] = useActionState<Result, FormData>(joinMenu.bind(null, token), undefined);
  return (
    <form action={action} className="pile g24" noValidate>
      <div className="champ">
        <label htmlFor="prenom">Votre prénom</label>
        <input className="saisie" id="prenom" name="prenom" autoComplete="given-name" maxLength={40} placeholder="Ex : Camille" defaultValue={name} />
      </div>
      {state?.error && <p className="erreur" role="alert">{state.error}</p>}
      <button className="btn principal" disabled={pending}>Participer</button>
    </form>
  );
}
