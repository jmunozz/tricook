import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandBar } from "@/components/bars";
import { Icon } from "@/components/icon";
import { MenuDays } from "@/components/menu-days";
import { MenuCard, Screen } from "@/components/ui";
import { collaborate } from "@/lib/account-actions";
import { people } from "@/lib/domain/courses";
import { dateRange } from "@/lib/domain/dates";
import { getMyMenus, getPublicMenu, getSlots } from "@/lib/queries";
import { getPerson } from "@/lib/session";

type Props = { params: Promise<{ token: string }> };
const summary = (m: { startDate: string; endDate: string; peopleCount: number }) => `${m.startDate === m.endDate ? "Le" : "Du"} ${dateRange(m.startDate, m.endDate)}, ${people(m.peopleCount)}`;

/** Aussi l'aperçu affiché par WhatsApp et les autres messageries. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getPublicMenu((await params).token);
  if (!found) return { title: "Menu introuvable" };
  const description = summary(found.menu);
  return { title: found.menu.name, description, openGraph: { title: `Menu : ${found.menu.name}`, description, siteName: "LeMenu", locale: "fr_FR" } };
}

/** Lisible par toute personne qui a le lien, sans s'identifier. */
export default async function PublicMenu({ params }: Props) {
  const { token } = await params;
  const [found, person] = await Promise.all([getPublicMenu(token), getPerson()]);
  if (!found) notFound();
  const { menu } = found;
  const [slots, mine] = await Promise.all([getSlots(menu.id), person ? getMyMenus(person.id) : []]);
  const member = mine.some((m) => m.id === menu.id);
  return (
    <Screen nav={false}>
      <BrandBar user={false} />
      <MenuCard bottom>
        <header className="entete" style={{ gap: 6 }}><h1>{menu.name}</h1><p className="aide">{summary(menu)}</p></header>
        <MenuDays slots={slots} />
      </MenuCard>
      {member ? (
        <Link className="btn principal" href={`/m/${menu.id}`}>Ouvrir le menu</Link>
      ) : (
        <form action={collaborate.bind(null, token)} className="pile g8">
          <button className="btn principal"><Icon name="inviter" />Collaborer à ce menu</button>
          <p className="aide centre">Proposez des recettes et partagez la liste de courses.</p>
        </form>
      )}
    </Screen>
  );
}
