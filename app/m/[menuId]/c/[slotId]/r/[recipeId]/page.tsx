import { notFound } from "next/navigation";
import { RecipeView } from "@/components/recipe-view";
import { Screen } from "@/components/ui";
import { getMenu, getRecipe, getSlot } from "@/lib/queries";

export default async function RecipeInMenu({ params }: { params: Promise<{ menuId: string; slotId: string; recipeId: string }> }) {
  const { menuId, slotId, recipeId } = await params;
  const { menu } = await getMenu(menuId);
  const proposal = (await getSlot(menuId, slotId)).recipes.find((r) => r.id === recipeId);
  if (!proposal) notFound();
  const slotHref = `/m/${menuId}/c/${slotId}`;
  return (
    <Screen tab="menu" menuId={menuId}>
      <RecipeView data={await getRecipe(recipeId)} back={{ href: slotHref, label: "Créneau" }} editHref={`${slotHref}/r/${recipeId}/modifier`} byline={`Proposé par ${proposal.by}`} peopleCount={menu.peopleCount} />
    </Screen>
  );
}
