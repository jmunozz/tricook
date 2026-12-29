import Link from "next/link";
import { Invite } from "@/components/invite";
import { BrandBar, Screen } from "@/components/ui";
import { inviteUrl } from "@/lib/invite-url";
import { getMenu } from "@/lib/queries";

export default async function MenuCreated({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu } = await getMenu(menuId);
  return (
    <Screen tab="menu" menuId={menuId}>
      <BrandBar />
      <header className="entete"><p className="surtitre">{menu.name}</p><h1>Votre menu est créé</h1></header>
      <Invite url={await inviteUrl(menu.inviteToken)} name={menu.name} />
      <Link className="btn principal" href={`/m/${menuId}`}>Voir le menu</Link>
    </Screen>
  );
}
