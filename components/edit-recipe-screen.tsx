import { redirect } from "next/navigation";
import { getRecipe } from "@/lib/queries";
import { BackBar } from "./bars";
import { EditRecipe } from "./edit-recipe";

export async function EditRecipeScreen({ recipeId, backTo }: { recipeId: string; backTo: string }) {
  const { recipe, ingredients, isAuthor } = await getRecipe(recipeId);
  if (!isAuthor) redirect(backTo);
  return (
    <>
      <BackBar href={backTo} label="Recette" />
      <header className="entete"><h1>Modifier la recette</h1><p className="sous-titre">Les courses se mettent à jour quand vous enregistrez.</p></header>
      <EditRecipe id={recipeId} backTo={backTo} draft={{
        title: recipe.title, course: recipe.course, servings: recipe.servings, tools: recipe.tools, steps: recipe.steps, sourceUrl: recipe.sourceUrl, doubts: [],
        ingredients: ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, aisle: i.aisle, quote: "", doubt: null })),
      }} />
    </>
  );
}
