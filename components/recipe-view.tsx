import Link from "next/link";
import type { getRecipe } from "@/lib/queries";
import { COURSE_LABELS, people } from "@/lib/domain/courses";
import { formatQuantity, scale } from "@/lib/domain/units";
import { BackBar } from "./bars";
import { Favorite } from "./favorite";
import { Icon } from "./icon";
import { Divider, Dotted, MenuCard } from "./ui";

type Props = { data: Awaited<ReturnType<typeof getRecipe>>; back: { href: string; label: string }; editHref: string; byline: string; /** Nombre de personnes du menu ; sans lui, on montre les quantités d'origine. */ peopleCount?: number };

export function RecipeView({ data: { recipe, ingredients, isAuthor, favorite }, back, editHref, byline, peopleCount }: Props) {
  const count = peopleCount ?? recipe.servings;
  return (
    <>
      <BackBar {...back}>
        {isAuthor && <Link className="btn compact" href={editHref} aria-label="Modifier"><Icon name="crayon" size={16} /><span className="large">Modifier</span></Link>}
        <Favorite id={recipe.id} title={recipe.title} favorite={favorite} />
      </BackBar>
      <MenuCard>
        <header className="entete"><span className="badge">{COURSE_LABELS[recipe.course]}</span><h1>{recipe.title}</h1><p className="sous-titre">{byline}</p></header>
        <Divider>Ingrédients</Divider>
        <p className="info"><Icon name="personnes" /><span>{count === recipe.servings ? "Quantités pour" : "Quantités adaptées pour"} <strong style={{ whiteSpace: "nowrap" }}>{people(count)}</strong></span></p>
        <div className="pile g6">{ingredients.map((i) => <Dotted key={i.id} name={i.name} value={formatQuantity(scale(i.quantity, i.unit, recipe.servings, count), i.unit)} />)}</div>
        {recipe.tools.length > 0 && <><Divider>Ustensiles</Divider><div className="etiquettes">{recipe.tools.map((t) => <span key={t} className="ustensile">{t}</span>)}</div></>}
        {recipe.steps.length > 0 && <><Divider>Étapes</Divider><ol className="pile g12">{recipe.steps.map((s, i) => <li key={i} className="etape"><span className="numero" aria-hidden="true">{i + 1}</span><span>{s}</span></li>)}</ol></>}
      </MenuCard>
    </>
  );
}
