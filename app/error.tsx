"use client";
import { Icon } from "@/components/icon";
import { BrandBar, Screen } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Screen nav={false}>
      <BrandBar />
      <header className="entete"><Icon name="alerte" size={40} /><h1>Ça n’a pas marché</h1><p className="sous-titre">Vérifiez votre connexion, puis réessayez.</p></header>
      <button type="button" className="btn principal" onClick={reset}>Réessayer</button>
    </Screen>
  );
}
