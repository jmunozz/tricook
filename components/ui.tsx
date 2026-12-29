import Link from "next/link";
import type { ReactNode } from "react";
import type { Person } from "@/lib/session";
import { Icon } from "./icon";

export type Tab = "menu" | "courses" | "recettes";

/** Un écran : contenu défilant et barre du bas. Sans menu courant, « Menu » mène à la création. */
export function Screen({ children, tab, menuId, nav = true }: { children: ReactNode; tab?: Tab; menuId?: string | null; nav?: boolean }) {
  const links: [Tab, string, string][] = [
    ["menu", "Menu", menuId ? `/m/${menuId}` : "/nouveau"],
    ["courses", "Courses", menuId ? `/m/${menuId}/courses` : "/nouveau"],
    ["recettes", "Recettes", "/recettes"],
  ];
  return (
    <div className="ecran">
      <main className="contenu">{children}</main>
      {nav && (
        <nav className="nav" aria-label="Navigation">
          <div>
            {links.map(([key, label, href]) => (
              <Link key={key} href={href} aria-current={tab === key ? "page" : undefined}><Icon name={key} size={22} />{label}</Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

export function BackBar({ href, label, children }: { href: string; label: string; children?: ReactNode }) {
  return (
    <div className="barre">
      <Link className="lien gris" href={href}><Icon name="retour" size={16} />{label}</Link>
      {children && <div className="barre-actions">{children}</div>}
    </div>
  );
}

export function BrandBar({ person }: { person?: Person | null }) {
  return (
    <div className="barre">
      <Link className="marque" href="/"><Icon name="cloche" size={24} />LeMenu</Link>
      {person && (
        <Link className="profil" href="/profil" aria-label={`${person.name} : mon profil et mes menus`}>
          <span className="pastille" aria-hidden="true">{initial(person.name)}</span><span>{person.name}</span>
        </Link>
      )}
    </div>
  );
}

export const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? "?";

export function Divider({ children, as: Tag = "h2" }: { children: ReactNode; as?: "h2" | "p" }) {
  return <div className="intertitre"><Tag>{children}</Tag></div>;
}

export function MenuCard({ children, bottom = false, label }: { children: ReactNode; bottom?: boolean; label?: string }) {
  return (
    <section className="carte menu" aria-label={label}>
      <div className="vichy" aria-hidden="true" />
      <div className="carte-corps">{children}</div>
      {bottom && <div className="vichy" aria-hidden="true" />}
    </section>
  );
}

/** Une ligne « nom ……… quantité ». */
export function Dotted({ name, value }: { name: string; value: string }) {
  return <div className={value ? "conduite" : "conduite seule"}><span>{name}</span><span>{value}</span></div>;
}

export function Plate({ full = false, size = 26 }: { full?: boolean; size?: number }) {
  const line = full ? "#2453A6" : "#B4BCCD";
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 26 26">
      <circle cx="13" cy="13" r="11.5" fill="#fff" stroke={line} strokeWidth={size > 40 ? 1 : 1.8} />
      <circle cx="13" cy="13" r="7.5" fill={full ? "#E0000F" : "none"} stroke={line} strokeWidth={size > 40 ? 0.6 : 1} />
    </svg>
  );
}
