import { Invite } from "@/components/invite";
import { BackBar, Screen } from "@/components/ui";
import { inviteUrl } from "@/lib/invite-url";
import { getMenu } from "@/lib/queries";

export default async function Share({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu } = await getMenu(menuId);
  return (
    <Screen tab="menu" menuId={menuId}>
      <BackBar href={`/m/${menuId}`} label="Menu" />
      <header className="entete"><p className="surtitre">{menu.name}</p><h1>Partager le menu</h1></header>
      <Invite url={await inviteUrl(menu.inviteToken)} name={menu.name} />
    </Screen>
  );
}
