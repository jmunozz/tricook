import { RecipeView } from "@/components/recipe-view";
import { Screen } from "@/components/ui";
import { getCurrentMenu, getRecipe } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export default async function RecipePage({ params }: { params: Promise<{ recipeId: string }> }) {
  const { recipeId } = await params;
  const person = await requirePerson();
  const [data, menu] = await Promise.all([getRecipe(recipeId), getCurrentMenu(person.id, person.currentMenuId)]);
  return (
    <Screen tab="recettes" menuId={menu?.id}>
      <RecipeView data={data} back={{ href: "/recettes", label: "Recettes" }} editHref={`/recettes/${recipeId}/modifier`} byline={data.isAuthor ? "Votre recette" : `Recette de ${data.author}`} />
    </Screen>
  );
}
