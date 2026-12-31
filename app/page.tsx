import { redirect } from "next/navigation";
import { getCurrentMenu } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export default async function Home() {
  const person = await requirePerson();
  const menu = await getCurrentMenu(person.id, person.currentMenuId);
  redirect(menu ? `/m/${menu.id}` : "/nouveau");
}
