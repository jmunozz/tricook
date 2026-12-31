import Link from "next/link";
import type { ReactNode } from "react";
import { withNext } from "@/lib/next-path";
import { Icon } from "./icon";
import { GuestsScene, LandingBar, RecipeScene, ShoppingScene } from "./landing-scenes";
import { Divider, Logo, MenuCard } from "./ui";

const START = withNext("/identification", "/nouveau");
/** Le trait de feutre blanc sur lequel le titre est posé. */
const SCRIBBLE = "M114 13.7C184 15.0 266 22.4 336 24.7C266 27.8 110 30.5 40 34.5C110 34.0 321 46.6 391 47.1C321 50.8 79 51.8 9 56.5C79 55.0 321 65.0 391 64.5C321 65.9 82 75.3 12 77.7C82 79.0 314 83.4 384 85.7C314 85.1 90 96.1 20 96.5C90 97.9 306 105.0 376 107.4C306 108.2 82 115.7 12 117.6C82 118.3 310 124.2 380 125.9C310 128.2 85 133.4 15 136.7C85 134.7 321 147.9 391 146.9C321 147.2 88 155.8 18 157.0C88 159.7 321 165.3 391 169.1C321 167.9 90 179.1 20 179.0C90 182.2 313 185.7 383 189.9C313 189.1 88 197.3 18 197.5C88 199.6 321 206.7 391 209.8C321 208.8 95 218.8 25 218.8C95 219.5 321 227.1 391 228.8C321 229.3 79 238.0 9 239.6C79 238.0 310 249.2 380 248.7C310 250.9 93 257.2 23 260.4C93 261.3 319 267.9 389 269.7C319 271.9 89 277.6 19 280.7C89 281.9 318 288.8 388 291.0C318 292.3 104 298.0 34 300.4C104 301.5 265 307.2 335 309.4C265 309.2 158 319.7 88 320.5";

/** La page d'accueil, pour qui arrive sans être identifié. */
export function Landing() {
  return (
    <div className="accueil">
      <LandingBar>
        <Logo />
        <Link className="profil" href="/connexion"><span className="pastille claire" aria-hidden="true"><Icon name="personne" size={20} /></span>Se connecter</Link>
      </LandingBar>
      <main>
        <section className="accroche nappe">
          <div className="accroche-texte">
            <svg className="gribouillis" aria-hidden="true" viewBox="0 0 400 340" preserveAspectRatio="none"><path d={SCRIBBLE} fill="none" stroke="#fff" strokeWidth="15.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <div className="pile g14"><h1>On mange quoi pendant les vacances ?</h1><p>Composez le menu du séjour à plusieurs. Chacun propose ses recettes, LeMenu fait la liste de courses.</p></div>
            <div className="pile g8"><Link className="btn principal" href={START}>Créer un menu</Link><p className="aide">Gratuit, et un pseudo suffit.</p></div>
          </div>
          <div className="exemple" role="img" aria-label="Exemple de menu : Noël en Cévennes, avec les recettes choisies pour mercredi et jeudi"><ExampleMenu /></div>
        </section>
        <Argument title="Tout le monde met la main à la pâte" scene={<GuestsScene />}>Partagez le lien du menu. Chacun l’ouvre, choisit un pseudo et propose ses plats, sans rien installer.</Argument>
        <Argument tinted title="N’importe quelle recette, ajoutée en 1 clic" scene={<RecipeScene />}>Collez un texte ou un lien, ou prenez le livre en photo. LeMenu crée la recette avec les ingrédients, les quantités, les étapes à suivre. Vous pouvez aussi l’enregistrer pour plus tard.</Argument>
        <Argument title="La liste de courses se fait toute seule" scene={<ShoppingScene />}>Les ingrédients de toutes les recettes s’additionnent, pour le bon nombre de personnes, et se rangent par rayon.</Argument>
        <section className="appel nappe">
          <div className="carte"><h2>C’est quand, votre prochain séjour ?</h2><Link className="btn principal" href={START}>Créer un menu</Link></div>
        </section>
      </main>
      <footer>Créé avec <span role="img" aria-label="amour"><Icon name="coeur" size={16} filled /></span> par Jordan</footer>
    </div>
  );
}

function Argument({ title, children, scene, tinted = false }: { title: string; children: ReactNode; scene: ReactNode; tinted?: boolean }) {
  return <section className={tinted ? "argument teinte" : "argument"}><div><div className="pile g12"><h2>{title}</h2><p>{children}</p></div>{scene}</div></section>;
}

/** Le haut d'une vraie page de menu. */
function ExampleMenu() {
  return (
    <MenuCard bottom>
      <div className="entete g10">
        <p className="exemple-nom">Noël en Cévennes</p>
        <p className="aide">Du 23 au 27 décembre, 8 personnes</p>
        <p className="badge gris">Menu en cours : 5 repas restent à choisir</p>
      </div>
      <Evening day="Mercredi 23 décembre" dishes={[{ course: "Plat", title: "Curry de crevettes", by: "Alix" }, { course: "Dessert", title: "Salade de mangue", by: "Sacha" }]} />
      <Evening day="Jeudi 24 décembre" dishes={[{ title: "Saumon et pommes vapeur", by: "Papi" }]} />
    </MenuCard>
  );
}

function Evening({ day, dishes }: { day: string; dishes: { course?: string; title: string; by: string }[] }) {
  return (
    <div className="pile g18">
      <Divider as="p">{day}</Divider>
      <div className="entete g12">
        <span className="surtitre"><Icon name="soir" size={13} />Soir</span>
        {dishes.map((d) => <div key={d.title} className="entete g2">{d.course && <span className="surtitre gris">{d.course}</span>}<span className="nom">{d.title}</span><span className="note italique">par {d.by}</span></div>)}
      </div>
    </div>
  );
}
