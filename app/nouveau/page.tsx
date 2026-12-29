import type { Metadata } from "next";
import { MenuForm } from "@/components/menu-form";
import { BackBar, BrandBar, Screen } from "@/components/ui";
import { getCurrentMenu } from "@/lib/queries";
import { getPerson } from "@/lib/session";

export const metadata: Metadata = { title: "Nouveau menu" };

export default async function NewMenu() {
  const person = await getPerson();
  const current = person && (await getCurrentMenu(person.id, person.currentMenuId));
  return (
    <Screen tab="menu" menuId={current?.id} nav={Boolean(person)}>
      {current ? <BackBar href="/profil" label="Mon profil" /> : <BrandBar />}
      <header className="entete"><h1>Nouveau menu</h1></header>
      <MenuForm initial={{ person: person?.name ?? "", name: "", from: "", to: "", people: null, off: [] }} />
    </Screen>
  );
}
