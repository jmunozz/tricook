import Link from "next/link";
import type { ReactNode } from "react";
import { getPerson } from "@/lib/session";
import { Icon } from "./icon";
import { initial, Logo } from "./ui";

/** Toujours en haut à droite, sauf là où l'on s'identifie et sur la page publique d'un menu. */
export async function UserButton({ short = false }: { short?: boolean }) {
  const person = await getPerson();
  if (!person) return <Link className="profil court" href="/profil" aria-label="Mon profil"><span className="pastille"><Icon name="personne" /></span></Link>;
  return (
    <Link className={short ? "profil court" : "profil"} href="/profil" aria-label={`${person.name} : mon profil et mes menus`}>
      <span className="pastille" aria-hidden="true">{initial(person.name)}</span>
      {!short && <span>{person.name}</span>}
    </Link>
  );
}

export function BrandBar({ user = true }: { user?: boolean }) {
  return <div className="barre"><Logo />{user && <UserButton />}</div>;
}

export function BackBar({ href, label, user = true, children }: { href: string; label: string; user?: boolean; children?: ReactNode }) {
  return (
    <div className="barre">
      <Link className="lien gris" href={href}><Icon name="retour" size={16} />{label}</Link>
      {(children || user) && <div className="barre-actions">{children}{user && <UserButton short />}</div>}
    </div>
  );
}
