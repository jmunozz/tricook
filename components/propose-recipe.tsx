"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { addToSlot, createRecipe } from "@/lib/actions";
import { attempt } from "@/lib/attempt";
import { people, type Course } from "@/lib/domain/courses";
import { emptyDraft, MAX_PHOTOS, MAX_TEXT, type ExtractionEvent, type ExtractionFailure, type RecipeDraft } from "@/lib/extraction/draft";
import { shrinkPhoto } from "@/lib/photos";
import { CoursePicker } from "./course-picker";
import { Icon, type IconName } from "./icon";
import { RecipeForm } from "./recipe-form";

type Source = "texte" | "lien" | "photos" | "enregistrees";
type Photo = { id: number; blob: Blob; url: string };
type Phase =
  | { name: "saisie" }
  | { name: "lecture"; done: number; ready?: Extract<ExtractionEvent, { type: "recette" }> }
  | { name: "echec"; reason: ExtractionFailure; pages: number[]; draft?: RecipeDraft }
  | { name: "verification"; draft: RecipeDraft; review: boolean };

type Props = {
  target: { menuId: string; slotId: string } | null;
  back: { href: string; label: string };
  eyebrow?: string;
  title: string;
  hint?: string;
  saved?: { id: string; title: string; servings: number }[];
  /** Bouton utilisateur, préparé par le serveur. */
  user: ReactNode;
};

const TABS: Record<Source, { label: string; icon: IconName }> = {
  texte: { label: "Texte", icon: "texte" }, lien: { label: "Lien", icon: "lien" }, photos: { label: "Photos", icon: "photo" }, enregistrees: { label: "Enregistrées", icon: "coeur" },
};
const STEPS = ["Ingrédients et quantités", "Ustensiles", "Étapes"];
let photoId = 0;

/** Du texte, d'un lien ou de photos jusqu'à la recette vérifiée. Tout le parcours tient dans cette page. */
export function ProposeRecipe({ target, back, eyebrow, title, hint, saved, user }: Props) {
  const [phase, setPhase] = useState<Phase>({ name: "saisie" });
  const [source, setSource] = useState<Source>("texte");
  const [course, setCourse] = useState<Course>("plat");
  const [courseChosen, setCourseChosen] = useState(false);
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);

  // Une recette lue mais pas encore validée survit à un rechargement ou à un appel reçu.
  const storageKey = `lemenu:brouillon:${target?.slotId ?? "nouvelle"}`;
  useEffect(() => {
    try {
      const kept = sessionStorage.getItem(storageKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage n'existe pas au rendu serveur
      if (kept) setPhase({ name: "verification", draft: JSON.parse(kept) as RecipeDraft, review: true });
    } catch { /* Stockage indisponible. */ }
    return () => abort.current?.abort();
  }, [storageKey]);
  const keep = (draft: RecipeDraft | null) => {
    try {
      if (draft) sessionStorage.setItem(storageKey, JSON.stringify(draft));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Stockage indisponible. */ }
  };

  useEffect(() => { window.scrollTo(0, 0); }, [phase.name]);

  const backToForm = (to?: Source) => {
    abort.current?.abort();
    keep(null);
    setError("");
    if (to) setSource(to);
    setPhase({ name: "saisie" });
  };
  const verify = (draft: RecipeDraft, review = true) => {
    if (review) keep(draft);
    setPhase({ name: "verification", draft, review });
  };

  async function read() {
    const form = new FormData();
    if (courseChosen) form.set("type", course);
    if (source === "texte") {
      if (!text.trim()) return setError("Collez ou écrivez la recette.");
      form.set("texte", text);
    } else if (source === "lien") {
      if (!url.trim()) return setError("Collez le lien de la recette.");
      form.set("lien", url);
    } else {
      if (photos.length === 0) return setError("Ajoutez au moins une photo.");
      photos.forEach((p, i) => form.append("photo", p.blob, `page-${i + 1}.jpg`));
    }
    setError("");
    setPhase({ name: "lecture", done: 0 });
    const controller = (abort.current = new AbortController());
    try {
      const response = await fetch("/api/extraction", { method: "POST", body: form, signal: controller.signal });
      if (!response.ok || !response.body) throw new Error(String(response.status));
      let finished = false;
      for await (const event of lines(response.body)) {
        if (event.type === "etape") setPhase({ name: "lecture", done: event.done });
        if (event.type === "echec") { finished = true; setPhase({ name: "echec", reason: event.reason, pages: event.unreadablePages ?? [] }); }
        if (event.type === "recette") {
          finished = true;
          if (event.unreadablePages.length) setPhase({ name: "echec", reason: "photo-illisible", pages: event.unreadablePages, draft: event.draft });
          else { keep(event.draft); setPhase({ name: "lecture", done: 3, ready: event }); }
        }
      }
      if (!finished) throw new Error("réponse incomplète");
    } catch {
      if (!controller.signal.aborted) setPhase({ name: "echec", reason: "indisponible", pages: [] });
    }
  }

  const addPhotos = async (files: FileList | null, replace?: number) => {
    setError("");
    for (const file of Array.from(files ?? [])) {
      try {
        const blob = await shrinkPhoto(file);
        const photo = { id: ++photoId, blob, url: URL.createObjectURL(blob) };
        setPhotos((p) => (replace === undefined ? [...p, photo].slice(0, MAX_PHOTOS) : p.map((x, i) => (i === replace ? photo : x))));
      } catch {
        setError("Cette image ne s’ouvre pas. Essayez une photo ou une capture d’écran.");
      }
    }
  };

  if (phase.name === "saisie") {
    const tabs = (Object.keys(TABS) as Source[]).filter((s) => s !== "enregistrees" || saved);
    return (
      <>
        <div className="barre"><Link className="lien gris" href={back.href}><Icon name="retour" size={16} />{back.label}</Link>{user}</div>
        <header className="entete">
          {eyebrow && <p className="surtitre">{eyebrow}</p>}
          <h1>{title}</h1>
          {hint && <p className="sous-titre">{hint}</p>}
        </header>
        {source !== "enregistrees" && <CoursePicker value={course} onChange={(c) => { setCourse(c); setCourseChosen(true); }} />}
        <div className={saved ? "onglets quatre" : "onglets"} role="tablist" aria-label="Façon d’ajouter la recette">
          {tabs.map((s) => (
            <button key={s} type="button" role="tab" id={`tab-${s}`} aria-selected={s === source} aria-controls="panneau" onClick={() => { setSource(s); setError(""); }}><Icon name={TABS[s].icon} />{TABS[s].label}</button>
          ))}
        </div>
        <div className="pile g18" role="tabpanel" id="panneau" aria-labelledby={`tab-${source}`}>
          {source === "enregistrees" && target && saved ? <Saved target={target} saved={saved} /> : (
            <form className="pile g18" noValidate onChange={() => setError("")} onSubmit={(e) => { e.preventDefault(); void read(); }}>
              {source === "texte" && (
                <div className="champ">
                  <label htmlFor="src">Collez le texte ou décrivez la recette</label>
                  <textarea className="saisie" id="src" maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder="Curry de crevettes pour 4 : 600 g de crevettes, 2 oignons, 2 c. à soupe de pâte de curry, une petite brique de crème…" />
                </div>
              )}
              {source === "lien" && (
                <div className="champ">
                  <label htmlFor="url">Lien de la recette</label>
                  <input className="saisie" id="url" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
                  <p className="note">On récupère les ingrédients et les étapes depuis la page.</p>
                </div>
              )}
              {source === "photos" && (
                <>
                  <p className="aide">Prenez la recette papier en photo, une photo par page.</p>
                  <PhotoGrid photos={photos} onAdd={addPhotos} onRemove={(id) => setPhotos((p) => p.filter((x) => x.id !== id))} />
                </>
              )}
              {error && <p className="erreur" role="alert">{error}</p>}
              <button className="btn principal"><Icon name="etincelles" />Créer la recette</button>
            </form>
          )}
        </div>
      </>
    );
  }

  if (phase.name === "lecture") {
    const ready = phase.ready;
    return (
      <>
        <TopButton label={ready ? title : "Annuler"} onClick={() => backToForm()} user={user} />
        <header className="entete">
          <h1>{ready ? "La recette est prête" : "On lit la recette"}</h1>
          <p className="sous-titre">{ready ? "Il ne reste qu’à la vérifier." : "Quelques secondes suffisent en général."}</p>
        </header>
        <div className={ready ? "carte lecture prete" : "carte lecture"}>
          <Icon name="etincelles" size={40} />
          <ul className="pile g12">
            {STEPS.map((s, i) => (
              <li key={s} className={i < phase.done ? "fait" : i === phase.done ? "en-cours" : undefined}>
                {i < phase.done ? <Icon name="fait" size={20} /> : i === phase.done ? <Icon name="tourne" size={20} /> : <span className="attente" />}{s}
              </li>
            ))}
          </ul>
          <div className="jauge" aria-hidden="true"><span style={{ width: `${8 + (phase.done * 92) / 3}%` }} /></div>
        </div>
        <p className="invisible" role="status">{ready ? "La recette est prête" : "Lecture de la recette en cours"}</p>
        {ready && <button type="button" className="btn principal" autoFocus onClick={() => verify(ready.draft)}>Vérifier la recette</button>}
        <p className="aide centre">Vous pourrez tout corriger avant de valider.</p>
      </>
    );
  }

  if (phase.name === "echec") {
    const page = phase.pages[0];
    const retake = page !== undefined && phase.reason === "photo-illisible";
    const m = failureText(phase.reason, page, photos.length);
    return (
      <>
        <TopButton label={title} onClick={() => backToForm()} user={user} />
        <header className="entete" role="alert"><Icon name="alerte" size={40} /><h1>{m.title}</h1><p className="sous-titre">{m.help}</p></header>
        {retake && (
          <div className="photos">
            {photos.map((p, i) => <figure key={p.id} className={phase.pages.includes(i + 1) ? "vignette ratee" : "vignette"}>
              {/* eslint-disable-next-line @next/next/no-img-element -- image locale, jamais envoyée au serveur d'images */}
              <img src={p.url} alt="" /><figcaption>Page {i + 1}, {phase.pages.includes(i + 1) ? "à reprendre" : "lue"}</figcaption>
            </figure>)}
          </div>
        )}
        <div className="actions">
          {retake && (
            <label className="btn principal">Reprendre {photos.length > 1 ? `la page ${page}` : "la photo"}
              <input className="invisible" type="file" accept="image/*" capture="environment" onChange={async (e) => { await addPhotos(e.target.files, page - 1); backToForm("photos"); }} />
            </label>
          )}
          {phase.draft && <button type="button" className="btn" onClick={() => verify(phase.draft!)}>Continuer sans {phase.pages.length > 1 ? "ces pages" : "cette page"}</button>}
          {(phase.reason === "lien-bloque" || phase.reason === "lien-introuvable" || phase.reason === "lien-invalide") && (
            <>
              <button type="button" className="btn principal" onClick={() => backToForm("texte")}>Coller le texte</button>
              <button type="button" className="btn" onClick={() => { setUrl(""); backToForm("lien"); }}>Essayer un autre lien</button>
            </>
          )}
          {(phase.reason === "sans-recette" || phase.reason === "trop-long") && <button type="button" className="btn principal" onClick={() => backToForm()}>{source === "texte" ? "Compléter le texte" : "Recommencer"}</button>}
          {phase.reason === "indisponible" && <button type="button" className="btn principal" onClick={() => void read()}>Réessayer</button>}
          {!retake && !phase.reason.startsWith("lien") && <button type="button" className="btn" onClick={() => verify(emptyDraft(course), false)}>Remplir la recette moi-même</button>}
        </div>
      </>
    );
  }

  return (
    <>
      <TopButton label={title} onClick={() => backToForm()} user={user} />
      <header className="entete">
        <h1>{phase.review ? "On a bien compris ?" : "Votre recette"}</h1>
        <p className="sous-titre">{phase.review ? "Corrigez ce qui ne va pas, puis validez." : "Il faut au moins un ingrédient."}</p>
      </header>
      <RecipeForm draft={phase.draft} review={phase.review} submitLabel="Valider la recette" onSubmit={async (input) => {
        // En cas de succès l'action redirige, donc rien ne s'exécute après : le brouillon s'oublie avant.
        keep(null);
        const failure = await attempt(() => createRecipe(target, input));
        if (!failure) return;
        if (phase.review) keep(phase.draft);
        return { error: failure };
      }} />
    </>
  );
}

function TopButton({ label, onClick, user }: { label: string; onClick: () => void; user: ReactNode }) {
  return <div className="barre"><button type="button" className="lien gris" onClick={onClick}><Icon name="retour" size={16} />{label}</button>{user}</div>;
}

function PhotoGrid({ photos, onAdd, onRemove }: { photos: Photo[]; onAdd: (files: FileList | null) => Promise<void>; onRemove: (id: number) => void }) {
  return (
    <div className="photos">
      {photos.map((p, i) => (
        <figure className="vignette" key={p.id}>
          {/* eslint-disable-next-line @next/next/no-img-element -- image locale */}
          <img src={p.url} alt="" /><figcaption>Page {i + 1}</figcaption>
          <button type="button" className="icone bleue" aria-label={`Retirer la page ${i + 1}`} onClick={() => onRemove(p.id)}><Icon name="croix" size={16} /></button>
        </figure>
      ))}
      {photos.length < MAX_PHOTOS && (
        <label className="ajout-photo"><Icon name="photo" size={24} />Ajouter une photo
          <input className="invisible" type="file" accept="image/*" multiple onChange={(e) => { void onAdd(e.target.files); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}

function Saved({ target, saved }: { target: { menuId: string; slotId: string }; saved: NonNullable<Props["saved"]> }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (saved.length === 0) return <p className="aide centre">Vos recettes apparaîtront ici dès que vous en aurez créé une.</p>;
  return (
    <>
      <div className="lignes">
        {saved.map((r) => (
          <button key={r.id} type="button" className="repas" disabled={pending}
            onClick={() => start(async () => { setError((await attempt(() => addToSlot(target.menuId, target.slotId, r.id))) ?? ""); })}>
            <span className="plein pile g2"><span className="nom">{r.title}</span><span className="note">{people(r.servings)}</span></span>
            <span className="lien"><Icon name="plus" size={16} />Choisir</span>
          </button>
        ))}
      </div>
      {error && <p className="erreur" role="alert">{error}</p>}
      <Link className="lien centre" href="/recettes">Voir toutes mes recettes<Icon name="suivant" size={16} /></Link>
    </>
  );
}

async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<ExtractionEvent> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const parts = buffer.split("\n");
    buffer = parts.pop()!;
    for (const part of parts) if (part) yield JSON.parse(part) as ExtractionEvent;
  }
}

function failureText(reason: ExtractionFailure, page: number | undefined, photoCount: number): { title: string; help: string } {
  switch (reason) {
    case "lien-invalide": return { title: "Ce lien ne marche pas", help: "Vérifiez l’adresse, ou copiez le texte de la recette et collez-le ici." };
    case "lien-introuvable": return { title: "Page introuvable", help: "Vérifiez l’adresse, ou copiez le texte de la recette et collez-le ici." };
    case "lien-bloque": return { title: "Ce site bloque la lecture", help: "Ouvrez la page, copiez le texte de la recette et collez-le ici." };
    case "photo-illisible": return { title: "La photo est illisible", help: photoCount > 1 && page ? `On n’arrive pas à lire la page ${page}. Reprenez-la bien à plat, avec plus de lumière.` : "Reprenez-la bien à plat, avec plus de lumière." };
    case "sans-recette": return { title: "On ne trouve pas de recette", help: "Il faut au moins un ingrédient. Complétez votre texte, ou remplissez la recette vous-même." };
    case "trop-long": return { title: "Cette recette est trop longue", help: "Gardez seulement les ingrédients et les étapes, puis recommencez." };
    case "plafond": return { title: "Trop de lectures aujourd’hui", help: "La lecture automatique reprendra demain. En attendant, vous pouvez remplir la recette vous-même." };
    case "indisponible": return { title: "La lecture n’a pas abouti", help: "Réessayez dans un instant, ou remplissez la recette vous-même." };
  }
}
