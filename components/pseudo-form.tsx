"use client";
import { useActionState } from "react";
import { choosePseudo } from "@/lib/account-actions";
import type { Result } from "@/lib/actions";

export function PseudoForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<Result, FormData>(choosePseudo.bind(null, next), undefined);
  return (
    <form action={action} className="pile g12" noValidate>
      <div className="champ">
        <label htmlFor="pseudo">Votre pseudo</label>
        <input className="saisie" id="pseudo" name="pseudo" autoComplete="nickname" maxLength={40} placeholder="Ex : Camille" />
      </div>
      {state?.error && <p className="erreur" role="alert">{state.error}</p>}
      <button className="btn principal" disabled={pending}>Continuer</button>
      <p className="aide centre">Sans compte : on vous reconnaît sur ce navigateur seulement.</p>
    </form>
  );
}
