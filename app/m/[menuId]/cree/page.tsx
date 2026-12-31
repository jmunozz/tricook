import Link from "next/link";
import { BrandBar } from "@/components/bars";
import { ShareLink } from "@/components/share-link";
import { Screen } from "@/components/ui";
import { shareUrl } from "@/lib/share-url";
import { getMenu } from "@/lib/queries";

export default async function MenuCreated({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu } = await getMenu(menuId);
  return (
    <Screen tab="menu" menuId={menuId}>
      <BrandBar />
      <header className="entete"><p className="surtitre">{menu.name}</p><h1>Votre menu est créé</h1></header>
      <ShareLink url={await shareUrl(menu.shareToken)} name={menu.name} />
      <Link className="btn principal" href={`/m/${menuId}`}>Voir le menu</Link>
    </Screen>
  );
}
