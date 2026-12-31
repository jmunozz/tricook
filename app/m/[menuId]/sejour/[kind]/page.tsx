import { notFound } from "next/navigation";
import { BackBar } from "@/components/bars";
import { Icon, type IconName } from "@/components/icon";
import { SupplyList } from "@/components/supply-list";
import { Screen } from "@/components/ui";
import type { SupplyKind } from "@/lib/db/schema";
import { getMenu, getSupplies } from "@/lib/queries";

const KINDS: Record<SupplyKind, { title: string; icon: IconName; help: string; placeholder: string }> = {
  "petit-dejeuner": { title: "Petit-déjeuner", icon: "petit-dejeuner", placeholder: "Ex : confiture", help: "Ce qui doit figurer sur la liste de courses pour le réveil, pour tout le séjour." },
  apero: { title: "Apéro", icon: "apero", placeholder: "Ex : olives", help: "Ce qui doit figurer sur la liste de courses pour les apéros et les petites faims." },
  placard: { title: "Placard", icon: "placard", placeholder: "Ex : vinaigre, éponges", help: "Cochez ce que vous avez déjà : on le retire des courses, même si une recette en demande. Le reste est à acheter." },
};

export default async function Supplies({ params }: { params: Promise<{ menuId: string; kind: string }> }) {
  const { menuId, kind } = await params;
  if (!Object.hasOwn(KINDS, kind)) notFound();
  const k = KINDS[kind as SupplyKind];
  const { menu } = await getMenu(menuId);
  const items = await getSupplies(menuId, kind as SupplyKind);
  return (
    <Screen tab="menu" menuId={menuId}>
      <BackBar href={`/m/${menuId}`} label="Menu" />
      <header className="entete"><Icon name={k.icon} size={28} /><p className="surtitre">{menu.name}</p><h1>{k.title}</h1><p className="sous-titre">{k.help}</p></header>
      <SupplyList menuId={menuId} kind={kind as SupplyKind} placeholder={k.placeholder} initial={items.map(({ id, name, quantity, unit, have }) => ({ id, name, quantity, unit, have }))} />
    </Screen>
  );
}
