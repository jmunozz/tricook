"use client";
import { Icon } from "@/components/icon";
import { Logo, Screen } from "@/components/ui";
import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Screen nav={false}>
      <div className="barre"><Logo /><Link className="profil court" href="/profil" aria-label="Mon profil"><span className="pastille"><Icon name="personne" /></span></Link></div>
      <header className="entete"><Icon name="alerte" size={40} /><h1>Ça n’a pas marché</h1><p className="sous-titre">Vérifiez votre connexion, puis réessayez.</p></header>
      <button type="button" className="btn principal" onClick={reset}>Réessayer</button>
    </Screen>
  );
}
