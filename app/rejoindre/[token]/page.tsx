import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { JoinForm } from "@/components/join-form";
import { BrandBar, MenuCard, Screen } from "@/components/ui";
import { dateRange } from "@/lib/domain/dates";
import { getInvitation, getMyMenus } from "@/lib/queries";
import { getPerson } from "@/lib/session";

type Props = { params: Promise<{ token: string }> };

/** Aperçu affiché par WhatsApp et les autres messageries. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const invitation = await getInvitation((await params).token);
  if (!invitation) return { title: "Invitation" };
  const description = `${invitation.creator} vous invite à composer le menu.`;
  return { title: invitation.menu.name, description, openGraph: { title: `Menu : ${invitation.menu.name}`, description, siteName: "LeMenu", locale: "fr_FR" } };
}

export default async function Join({ params }: Props) {
  const { token } = await params;
  const [invitation, person] = await Promise.all([getInvitation(token), getPerson()]);
  if (!invitation) {
    return (
      <Screen nav={false}>
        <BrandBar />
        <header className="entete"><Icon name="alerte" size={40} /><h1>Ce lien n’est plus valable</h1><p className="sous-titre">Demandez un nouveau lien à la personne qui vous a invité.</p></header>
        <Link className="btn principal" href="/">Aller à l’accueil</Link>
      </Screen>
    );
  }
  const { menu, creator } = invitation;
  if (person && (await getMyMenus(person.id)).some((m) => m.id === menu.id)) redirect(`/m/${menu.id}`);
  const range = dateRange(menu.startDate, menu.endDate);
  return (
    <Screen nav={false}>
      <BrandBar />
      <MenuCard>
        <header className="entete" style={{ padding: "8px 0" }}>
          <p className="surtitre">Invitation</p><h1>{menu.name}</h1>
          <p className="sous-titre">{creator} vous invite à composer le menu, {menu.startDate === menu.endDate ? "le" : "du"} {range}.</p>
        </header>
      </MenuCard>
      <JoinForm token={token} name={person?.name ?? ""} />
      <p className="aide">Pas besoin de compte. Votre prénom s’affiche à côté de vos recettes et reste enregistré sur ce téléphone.</p>
    </Screen>
  );
}
