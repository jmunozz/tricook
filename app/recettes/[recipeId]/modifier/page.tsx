import { EditRecipeScreen } from "@/components/edit-recipe-screen";
import { Screen } from "@/components/ui";
import { getCurrentMenu } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export default async function EditRecipePage({ params }: { params: Promise<{ recipeId: string }> }) {
  const { recipeId } = await params;
  const person = await requirePerson();
  const menu = await getCurrentMenu(person.id, person.currentMenuId);
  return <Screen tab="recettes" menuId={menu?.id}><EditRecipeScreen recipeId={recipeId} backTo={`/recettes/${recipeId}`} /></Screen>;
}
