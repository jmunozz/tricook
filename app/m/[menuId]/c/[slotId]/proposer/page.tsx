import { UserButton } from "@/components/bars";
import { ProposeRecipe } from "@/components/propose-recipe";
import { Screen } from "@/components/ui";
import { slotName } from "@/lib/domain/dates";
import { getMenu, getMyRecipes, getSlot } from "@/lib/queries";

export default async function Propose({ params }: { params: Promise<{ menuId: string; slotId: string }> }) {
  const { menuId, slotId } = await params;
  const { person } = await getMenu(menuId);
  const [slot, mine] = await Promise.all([getSlot(menuId, slotId), getMyRecipes(person.id)]);
  const already = new Set(slot.recipes.map((r) => r.id));
  return (
    <Screen tab="menu" menuId={menuId}>
      <ProposeRecipe user={<UserButton short />} target={{ menuId, slotId }} back={{ href: `/m/${menuId}/c/${slotId}`, label: "Créneau" }} eyebrow={slotName(slot.date, slot.moment)} title="Proposer une recette"
        saved={mine.filter((r) => !already.has(r.id)).map(({ id, title, servings }) => ({ id, title, servings }))} />
    </Screen>
  );
}
