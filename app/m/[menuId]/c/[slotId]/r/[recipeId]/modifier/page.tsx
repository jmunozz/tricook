import { EditRecipeScreen } from "@/components/edit-recipe-screen";
import { Screen } from "@/components/ui";

export default async function EditInMenu({ params }: { params: Promise<{ menuId: string; slotId: string; recipeId: string }> }) {
  const { menuId, slotId, recipeId } = await params;
  return <Screen tab="menu" menuId={menuId}><EditRecipeScreen recipeId={recipeId} backTo={`/m/${menuId}/c/${slotId}/r/${recipeId}`} /></Screen>;
}
