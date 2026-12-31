import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Landing } from "@/components/landing";
import { getCurrentMenu } from "@/lib/queries";
import { getPerson } from "@/lib/session";
import "./accueil.css";

const title = "LeMenu, le menu du séjour à plusieurs";
const description = "Composez le menu du séjour à plusieurs. Chacun propose ses recettes, LeMenu fait la liste de courses.";
export const metadata: Metadata = { title: { absolute: title }, description, openGraph: { title, description, siteName: "LeMenu", locale: "fr_FR" } };

/** La page d'accueil pour qui découvre LeMenu ; son menu pour qui est déjà identifié. */
export default async function Home() {
  const person = await getPerson();
  if (!person) return <Landing />;
  const menu = await getCurrentMenu(person.id, person.currentMenuId);
  redirect(menu ? `/m/${menu.id}` : "/nouveau");
}
