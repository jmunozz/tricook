import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { MyRecipes } from "@/components/my-recipes";
import { BrandBar, Screen } from "@/components/ui";
import { getCurrentMenu, getMyRecipes } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Mes recettes" };

export default async function Recipes() {
  const person = await requirePerson();
  const [recipes, menu] = await Promise.all([getMyRecipes(person.id), getCurrentMenu(person.id, person.currentMenuId)]);
  return (
    <Screen tab="recettes" menuId={menu?.id}>
      <BrandBar person={person} />
      <header className="entete"><h1>Mes recettes</h1></header>
      {recipes.length === 0 ? (
        <section className="carte pile g12 centre" style={{ padding: "28px 20px" }}>
          <h2>Aucune recette pour l’instant</h2>
          <p className="aide">Toutes les recettes que vous créez arrivent ici. Elles restent sur ce téléphone.</p>
          <Link className="btn principal" href="/recettes/nouvelle"><Icon name="plus" />Nouvelle recette</Link>
        </section>
      ) : (
        <>
          <MyRecipes recipes={recipes} canAdd={menu !== null} />
          <Link className="btn principal" href="/recettes/nouvelle"><Icon name="plus" />Nouvelle recette</Link>
        </>
      )}
    </Screen>
  );
}
