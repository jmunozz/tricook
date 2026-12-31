import Link from "next/link";
import { BrandBar } from "@/components/bars";
import { Screen } from "@/components/ui";
import { Icon } from "@/components/icon";

export default function NotFound() {
  return (
    <Screen nav={false}>
      <BrandBar />
      <header className="entete"><Icon name="alerte" size={40} /><h1>Page introuvable</h1><p className="sous-titre">Si vous cherchez un menu, redemandez son lien à la personne qui l’a créé.</p></header>
      <Link className="btn principal" href="/">Aller à l’accueil</Link>
    </Screen>
  );
}
