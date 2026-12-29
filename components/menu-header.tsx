import Link from "next/link";
import type { ReactNode } from "react";
import { people } from "@/lib/domain/courses";
import { dateRange } from "@/lib/domain/dates";
import { Icon } from "./icon";

type Props = { menu: { id: string; name: string; startDate: string; endDate: string; peopleCount: number }; isCreator: boolean; children: ReactNode };

export function MenuHeader({ menu, isCreator, children }: Props) {
  const summary = `${dateRange(menu.startDate, menu.endDate)}, ${people(menu.peopleCount)}`;
  return (
    <header className="entete" style={{ gap: 6 }}>
      <h1>{menu.name}</h1>
      {isCreator
        ? <Link className="lien" href={`/m/${menu.id}/modifier`} aria-label={`${summary} : modifier le nom, les dates, les personnes et les créneaux`}>{summary}<Icon name="crayon" size={16} /></Link>
        : <p className="aide">{summary}</p>}
      <div className="rang" style={{ alignSelf: "stretch", justifyContent: "center", gap: 8 }}>{children}</div>
    </header>
  );
}
