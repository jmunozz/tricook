import Link from "next/link";
import { BackBar } from "@/components/bars";
import { Icon } from "@/components/icon";
import { Refresh } from "@/components/refresh";
import { SlotRecipes } from "@/components/slot-recipes";
import { MenuCard, Plate, Screen } from "@/components/ui";
import { slotName } from "@/lib/domain/dates";
import { getMenu, getSlot } from "@/lib/queries";

export default async function SlotPage({ params }: { params: Promise<{ menuId: string; slotId: string }> }) {
  const { menuId, slotId } = await params;
  const { menu, person, isCreator } = await getMenu(menuId);
  const slot = await getSlot(menuId, slotId);
  const n = slot.recipes.length;
  return (
    <Screen tab="menu" menuId={menuId}>
      <Refresh menuId={menuId} revision={menu.revision} />
      <BackBar href={`/m/${menuId}`} label="Menu" />
      <header className="entete"><h1>{slotName(slot.date, slot.moment)}</h1><p className="sous-titre">{n === 0 ? "Aucune recette proposée" : n === 1 ? "1 recette proposée" : `${n} recettes proposées`}</p></header>
      <MenuCard label="Recettes proposées">
        {n > 0
          ? <SlotRecipes menuId={menuId} slotId={slotId} recipes={slot.recipes.map((r) => ({ id: r.id, title: r.title, course: r.course, by: r.by, removable: isCreator || r.proposedBy === person.id }))} />
          : <div className="entete g18" style={{ padding: "12px 0" }}><Plate size={72} /><p className="sous-titre">Personne n’a encore proposé de recette pour ce repas.</p></div>}
      </MenuCard>
      <Link className="btn principal" href={`/m/${menuId}/c/${slotId}/proposer`}><Icon name="plus" />{n ? "Ajouter une autre recette" : "Proposer une recette"}</Link>
    </Screen>
  );
}
