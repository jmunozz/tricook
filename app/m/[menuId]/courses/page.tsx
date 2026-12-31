import type { Metadata } from "next";
import Link from "next/link";
import { BrandBar } from "@/components/bars";
import { Icon } from "@/components/icon";
import { Refresh } from "@/components/refresh";
import { ShoppingList } from "@/components/shopping";
import { Screen } from "@/components/ui";
import { buildShoppingList } from "@/lib/domain/shopping";
import { getChecks, getMenu, getNeeds, getSlots } from "@/lib/queries";

export const metadata: Metadata = { title: "Courses" };

export default async function Shopping({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu } = await getMenu(menuId);
  const [{ needs, pantry }, checks, slots] = await Promise.all([getNeeds(menuId, menu.peopleCount), getChecks(menuId), getSlots(menuId)]);
  const list = buildShoppingList(needs, pantry, checks);
  const missing = slots.filter((s) => s.recipes.length === 0).length;
  return (
    <Screen tab="courses" menuId={menuId}>
      <Refresh menuId={menuId} revision={menu.revision} />
      <BrandBar />
      <header className="entete"><p className="surtitre">{menu.name}</p><h1>Courses</h1></header>
      {list.total === 0 ? (
        <section className="carte pile g12 centre" style={{ padding: "28px 20px" }}>
          <span style={{ color: "var(--bleu)", alignSelf: "center", display: "inline-flex" }}><Icon name="courses" size={32} /></span>
          <h2>Rien à acheter pour l’instant</h2>
          <p className="aide">La liste se remplit toute seule avec les recettes, le petit-déjeuner, l’apéro et le placard.</p>
          <Link className="btn principal" href={`/m/${menuId}`}>Voir le menu</Link>
        </section>
      ) : (
        <ShoppingList menuId={menuId} list={list}>
          {missing > 0 && <Link className="info" href={`/m/${menuId}`}>{missing > 1 ? `${missing} repas restent` : "1 repas reste"} à choisir : la liste va encore changer.</Link>}
        </ShoppingList>
      )}
    </Screen>
  );
}
