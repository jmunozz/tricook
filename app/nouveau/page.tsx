import type { Metadata } from "next";
import { BackBar, BrandBar } from "@/components/bars";
import { MenuForm } from "@/components/menu-form";
import { Screen } from "@/components/ui";
import { getCurrentMenu } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Nouveau menu" };

export default async function NewMenu() {
  const person = await requirePerson();
  const current = await getCurrentMenu(person.id, person.currentMenuId);
  return (
    <Screen tab="menu" menuId={current?.id}>
      {current ? <BackBar href="/profil" label="Mon profil" /> : <BrandBar />}
      <header className="entete"><h1>Nouveau menu</h1></header>
      <MenuForm initial={{ name: "", from: "", to: "", people: null, off: [] }} />
    </Screen>
  );
}
