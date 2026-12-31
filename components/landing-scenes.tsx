"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { Divider, Dotted, initial } from "./ui";

const THRESHOLDS = Array.from({ length: 21 }, (_, n) => n / 20);

/**
 * Une petite scène en boucle : `durations` dit combien de millisecondes dure chaque temps.
 * Elle démarre quand on la voit en entier (ou qu'elle remplit l'écran, s'il est trop petit) et revient au début quand elle est
 * sortie de l'écran. Si l'appareil demande moins d'animations, elle reste au temps `rest`.
 */
function useScene(durations: readonly number[], rest: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let now = 0;
    let playing: boolean | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = (next: number) => { now = next; setStep(next); };
    const advance = () => { show((now + 1) % durations.length); timer = setTimeout(advance, durations[now]); };
    const restart = () => {
      clearTimeout(timer);
      show(calm.matches ? rest : 0);
      if (playing && !calm.matches) timer = setTimeout(advance, durations[0]);
    };
    const watch = new IntersectionObserver((seen) => {
      for (const s of seen) {
        const whole = s.intersectionRatio >= 0.99 || s.intersectionRect.height >= (s.rootBounds?.height ?? innerHeight) * 0.9;
        const next = s.isIntersecting && (whole || playing === true);
        if (next !== playing) { playing = next; restart(); }
      }
    }, { rootMargin: "-64px 0px 0px", threshold: THRESHOLDS }); // 64 px : la barre du haut.
    watch.observe(ref.current!);
    calm.addEventListener("change", restart);
    return () => { clearTimeout(timer); watch.disconnect(); calm.removeEventListener("change", restart); };
  }, [durations, rest]);
  return [ref, step] as const;
}
const cx = (...names: (string | false)[]) => names.filter(Boolean).join(" ");

/** La barre du haut : sur la nappe tant qu'on est en haut de la page, blanche ensuite. */
export function LandingBar({ children }: { children: ReactNode }) {
  const top = useRef<HTMLSpanElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver((seen) => setScrolled(!seen.at(-1)!.isIntersecting));
    watch.observe(top.current!);
    return () => watch.disconnect();
  }, []);
  return <><span ref={top} className="haut-de-page" aria-hidden="true" /><header className={cx("accueil-barre nappe", scrolled && "defilee")}>{children}</header></>;
}

const GUESTS = ["Alix", "Papi", "Camille", "Sacha"];
const YOU = GUESTS.length;
const TURNS = [
  { who: 0, says: "Qui cuisine quoi ?" },
  { who: 1, says: "Jeudi, je fais un saumon." },
  { who: 2, says: "Vendredi midi, poulet rôti !" },
  { who: 0, says: "Et moi, un curry mercredi." },
  { who: 3, says: "Vendredi soir, une soupe." },
  { who: YOU, says: "Et vous, vous cuisinez quoi ?" },
];
/** `from` : le temps auquel quelqu'un prend ce repas. */
const MEALS = [
  { when: "Mercredi 23, soir", dish: "Curry de crevettes", who: 0, from: 3 },
  { when: "Jeudi 24, soir", dish: "Saumon et pommes vapeur", who: 1, from: 1 },
  { when: "Vendredi 25, midi", dish: "Poulet rôti aux carottes", who: 2, from: 2 },
  { when: "Vendredi 25, soir", dish: "Soupe de poireaux", who: 3, from: 4 },
  { when: "Samedi 26, midi", dish: "À vous !", who: YOU, from: 5 },
];
const TURNS_MS = [1800, 1900, 1900, 1900, 1900, 3800];

/** Chacun prend un repas à son tour. */
export function GuestsScene() {
  const [ref, step] = useScene(TURNS_MS, TURNS.length - 1);
  const speaker = TURNS[step]!.who;
  return (
    <div ref={ref} className="carte tablee" aria-hidden="true">
      <div className="convives">
        {[...GUESTS, "Vous"].map((name, k) => (
          <span key={name} className={cx("convive", TURNS.findIndex((t) => t.who === k) <= step && "arrive", k === speaker && "parle", k === YOU && "vous")}>
            <span>{k === YOU ? <Icon name="plus" size={20} /> : initial(name)}</span>{name}
          </span>
        ))}
      </div>
      <div className="bulle" style={{ "--qui": speaker } as React.CSSProperties}>
        {TURNS.map((t, k) => <span key={k} className={cx(k === step && "vue")}>{t.says}</span>)}
      </div>
      <div className="lignes">
        {MEALS.map((m) => (
          <div key={m.when} className={cx("place", step >= m.from && "prise", m.who === YOU && "vous")}>
            <span className="place-qui"><span>{m.who === YOU ? <Icon name="plus" /> : initial(GUESTS[m.who]!)}</span></span>
            <span className="pile"><span className="note">{m.when}</span><span className="place-plat"><i>À choisir</i><b>{m.dish}</b></span></span>
          </div>
        ))}
      </div>
    </div>
  );
}

const TABS: [IconName, string][] = [["texte", "Texte"], ["lien", "Lien"], ["photo", "Photos"], ["coeur", "Enregistrées"]];
const READING = ["Ingrédients et quantités", "Ustensiles", "Étapes"];
// 0 champ vide, 1 lien collé, 2 bouton pressé, 3 à 5 lecture, 6 tout est lu, 7 la recette.
const RECIPE_MS = [900, 1700, 260, 1100, 900, 1100, 600, 5200];

/** Un lien collé, la lecture, puis la recette. */
export function RecipeScene() {
  const [ref, step] = useScene(RECIPE_MS, 7);
  const read = step - 3; // Nombre de parties déjà lues.
  const reading = step >= 3 && step <= 6;
  return (
    <div ref={ref} className="carte scenes" aria-hidden="true">
      <div className={cx("scene g16", step <= 2 && "vue")}>
        <div className="onglets quatre">{TABS.map(([icon, label]) => <span key={icon} className={cx(icon === "lien" && "actif")}><Icon name={icon} size={20} />{label}</span>)}</div>
        <div className="pile g6">
          <span className="etiquette">Lien de la recette</span>
          <span className="saisie lien-colle"><span className={cx(step >= 1 && "colle")}>recettes.exemple/curry-crevettes</span></span>
          <span className="note">On récupère les ingrédients et les étapes depuis la page.</span>
        </div>
        <span className={cx("btn principal", step === 2 && "presse")}><Icon name="etincelles" />Créer la recette</span>
      </div>
      <div className={cx("scene g24", reading && "vue")}>
        <div className={cx("lecture", step === 6 && "prete")}>
          <Icon name="etincelles" size={40} />
          <span className="scene-titre">On lit la recette</span>
          <ul className="pile">
            {READING.map((part, k) => (
              <li key={part} className={cx(k < read && "fait", k === read && "en-cours")}>
                {k < read ? <Icon name="fait" size={20} /> : k === read ? <Icon name="tourne" size={20} /> : <span className="attente" />}{part}
              </li>
            ))}
          </ul>
          <div className="jauge"><span style={{ width: reading ? `${(Math.min(read + 1, 3) * 100) / 3}%` : 0 }} /></div>
        </div>
      </div>
      <div className={cx("scene g16 recette", step === 7 && "vue")}>
        <div className="pile g4 centre"><span className="scene-titre">Curry de crevettes</span><span className="aide">Quantités pour 8 personnes</span></div>
        <div className="pile g4">
          <Divider as="p">Ingrédients</Divider>
          <div><Dotted name="crevettes" value="1,2 kg" /><Dotted name="riz" value="600 g" /><Dotted name="crème liquide" value="400 ml" /><Dotted name="oignon" value="4 pièces" /></div>
        </div>
        <div className="pile g6">
          <Divider as="p">Étapes</Divider>
          {["Cuire le riz dans l’eau salée.", "Faire dorer l’oignon, puis les crevettes.", "Verser la crème et laisser frémir."].map((text, k) => <div key={k} className="etape"><span className="numero">{k + 1}</span><span>{text}</span></div>)}
        </div>
      </div>
    </div>
  );
}

const AISLES = [
  { aisle: "Fruits et légumes", item: "oignon", from: "Curry de crevettes, Poulet rôti aux carottes", quantity: "6 pièces" },
  { aisle: "Viandes et poissons", item: "crevettes", from: "Curry de crevettes", quantity: "1,2 kg" },
  { aisle: "Crèmerie", item: "crème liquide", from: "Curry de crevettes, Saumon et pommes vapeur, Soupe de poireaux", quantity: "900 ml" },
];
const SHOPPING_MS = [1000, 1000, 1000, 2600];

/** La liste se coche toute seule. */
export function ShoppingScene() {
  const [ref, step] = useScene(SHOPPING_MS, 1);
  return (
    <div ref={ref} className="carte liste" aria-hidden="true">
      {AISLES.map((a, k) => (
        <div key={a.aisle}>
          <Divider as="p">{a.aisle}</Divider>
          <div className={cx("article", step > k && "coche")}>
            <svg width="24" height="24" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" rx="4" strokeWidth="1.4" /><path d="M6.5 12.5l3.5 3.5 7.5-8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="quoi"><strong>{a.item}</strong><span className="note italique">{a.from}</span></span>
            <span className="combien">{a.quantity}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
