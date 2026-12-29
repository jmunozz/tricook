import { redirect } from "next/navigation";
import { getCurrentMenu } from "@/lib/queries";
import { getPerson } from "@/lib/session";

export default async function Home() {
  const person = await getPerson();
  const menu = person && (await getCurrentMenu(person.id, person.currentMenuId));
  redirect(menu ? `/m/${menu.id}` : "/nouveau");
}
