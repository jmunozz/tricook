import Link from "next/link";
import { BackBar } from "@/components/bars";
import { Icon } from "@/components/icon";
import { MenuDays } from "@/components/menu-days";
import { MenuHeader } from "@/components/menu-header";
import { MenuCard, Screen } from "@/components/ui";
import { getMenu, getSlots } from "@/lib/queries";

export default async function Preview({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu, isCreator } = await getMenu(menuId);
  return (
    <Screen tab="menu" menuId={menuId}>
      <BackBar href={`/m/${menuId}`} label="Menu" />
      <MenuHeader menu={menu} isCreator={isCreator}>
        <Link className="btn compact plein" style={{ maxWidth: 170 }} href={`/m/${menuId}/partager`}><Icon name="partager" size={16} />Partager</Link>
      </MenuHeader>
      <MenuCard bottom>
        <MenuDays slots={await getSlots(menuId)} />
      </MenuCard>
    </Screen>
  );
}
