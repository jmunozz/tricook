import { redirect } from "next/navigation";
import { BackBar } from "@/components/bars";
import { ChooseMeal } from "@/components/choose-meal";
import { Screen } from "@/components/ui";
import { dayName, MOMENT_LABELS } from "@/lib/domain/dates";
import { getCurrentMenu, getRecipe, getSlots } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export default async function AddToMenu({ params }: { params: Promise<{ recipeId: string }> }) {
  const { recipeId } = await params;
  const person = await requirePerson();
  const menu = await getCurrentMenu(person.id, person.currentMenuId);
  if (!menu) redirect("/nouveau");
  const [{ recipe }, slots] = await Promise.all([getRecipe(recipeId), getSlots(menu.id)]);
  const days = [...new Set(slots.map((s) => s.date))].map((date) => ({
    name: dayName(date),
    meals: slots.filter((s) => s.date === date).map((s) => ({ id: s.id, moment: MOMENT_LABELS[s.moment], recipes: s.recipes.map((r) => r.title).join(", ") })),
  }));
  return (
    <Screen tab="recettes" menuId={menu.id}>
      <BackBar href="/recettes" label="Recettes" />
      <header className="entete"><p className="surtitre">{menu.name}</p><h1>Ajouter au menu</h1><p className="sous-titre">{recipe.title}</p></header>
      <ChooseMeal menuId={menu.id} recipeId={recipeId} days={days} first={(slots.find((s) => s.recipes.length === 0) ?? slots[0]!).id} />
    </Screen>
  );
}
