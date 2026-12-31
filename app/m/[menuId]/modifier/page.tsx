import { redirect } from "next/navigation";
import { BackBar } from "@/components/bars";
import { MenuForm } from "@/components/menu-form";
import { Screen } from "@/components/ui";
import { daysBetween, MOMENTS } from "@/lib/domain/dates";
import { getMenu, getSlots } from "@/lib/queries";

export default async function EditMenu({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu, isCreator } = await getMenu(menuId);
  if (!isCreator) redirect(`/m/${menuId}`);
  const slots = await getSlots(menuId);
  const kept = new Set(slots.map((s) => `${s.date}-${s.moment}`));
  const off = daysBetween(menu.startDate, menu.endDate).flatMap((d) => MOMENTS.map((m) => `${d}-${m}`)).filter((k) => !kept.has(k));
  const planned = slots.flatMap((s) => s.recipes.map((r) => ({ slot: `${s.date}-${s.moment}`, title: r.title, by: r.by })));
  return (
    <Screen tab="menu" menuId={menuId}>
      <BackBar href={`/m/${menuId}`} label="Menu" />
      <header className="entete"><h1>Modifier le menu</h1></header>
      <MenuForm menuId={menuId} planned={planned} initial={{ name: menu.name, from: menu.startDate, to: menu.endDate, people: menu.peopleCount, off }} />
    </Screen>
  );
}
