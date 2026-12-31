import { UserButton } from "@/components/bars";
import { ProposeRecipe } from "@/components/propose-recipe";
import { Screen } from "@/components/ui";
import { getCurrentMenu } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export default async function NewRecipe() {
  const person = await requirePerson();
  const menu = await getCurrentMenu(person.id, person.currentMenuId);
  return <Screen tab="recettes" menuId={menu?.id}><ProposeRecipe user={<UserButton short />} target={null} back={{ href: "/recettes", label: "Recettes" }} title="Nouvelle recette" hint="Elle rejoint vos recettes, sans être dans un menu." /></Screen>;
}
