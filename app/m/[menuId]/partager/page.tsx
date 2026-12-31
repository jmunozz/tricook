import { BackBar } from "@/components/bars";
import { ShareLink } from "@/components/share-link";
import { Screen } from "@/components/ui";
import { shareUrl } from "@/lib/share-url";
import { getMenu } from "@/lib/queries";

export default async function Share({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu } = await getMenu(menuId);
  return (
    <Screen tab="menu" menuId={menuId}>
      <BackBar href={`/m/${menuId}`} label="Menu" />
      <header className="entete"><p className="surtitre">{menu.name}</p><h1>Partager le menu</h1></header>
      <ShareLink url={await shareUrl(menu.shareToken)} name={menu.name} />
    </Screen>
  );
}
