"use client";
import { useState, useTransition } from "react";
import type { RecipeInput, Result } from "@/lib/actions";
import { attempt } from "@/lib/attempt";
import { people } from "@/lib/domain/courses";
import { fromInput, parseQuantity, toInput, type InputUnit } from "@/lib/domain/units";
import type { RecipeDraft } from "@/lib/extraction/draft";
import { CoursePicker } from "./course-picker";
import { Icon } from "./icon";
import { Quantity } from "./quantity";
import { Divider, MenuCard } from "./ui";

type Row = { id: number; name: string; quantity: string; unit: InputUnit; aisle: RecipeDraft["ingredients"][number]["aisle"]; readName: string; quote: string; doubt: string | null };

let counter = 0;
const nextId = () => ++counter;

type Props = {
  draft: RecipeDraft;
  /** Montre d'où vient chaque ingrédient, et ce qu'il faut vérifier. */
  review?: boolean;
  submitLabel: string;
  onSubmit: (input: RecipeInput) => Promise<Result>;
};

export function RecipeForm({ draft, review = false, submitLabel, onSubmit }: Props) {
  const [title, setTitle] = useState(draft.title);
  const [course, setCourse] = useState(draft.course);
  const [servings, setServings] = useState(draft.servings);
  const [rows, setRows] = useState<Row[]>(() => draft.ingredients.map((i) => ({ id: nextId(), name: i.name, ...toInput(i.quantity, i.unit), aisle: i.aisle, readName: i.name, quote: i.quote, doubt: i.doubt })));
  const [tools, setTools] = useState(() => draft.tools.map((name) => ({ id: nextId(), name })));
  const [newTool, setNewTool] = useState("");
  const [steps, setSteps] = useState(() => draft.steps.map((text) => ({ id: nextId(), text })));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const patch = (id: number, change: Partial<Row>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const addTool = () => { if (newTool.trim()) { setTools((t) => [...t, { id: nextId(), name: newTool.trim() }]); setNewTool(""); } };
  const doubtful = rows.filter((r) => r.doubt);
  const count = doubtful.length + draft.doubts.length;

  const submit = () => {
    const unreadable = rows.find((r) => r.name.trim() && r.quantity.trim() && parseQuantity(r.quantity) === null);
    if (unreadable) return setError(`La quantité de « ${unreadable.name} » n’est pas un nombre.`);
    start(async () => {
      const typed = newTool.trim() ? [newTool.trim()] : [];
      const failure = await attempt(() => onSubmit({
        title, course, servings, sourceUrl: draft.sourceUrl,
        // Le rayon choisi à la lecture ne vaut plus si on a changé le nom de l'ingrédient.
        ingredients: rows.map((r) => ({ name: r.name, ...fromInput(r.quantity, r.unit), aisle: r.name === r.readName ? r.aisle : null })),
        tools: [...tools.map((t) => t.name), ...typed],
        steps: steps.map((s) => s.text),
      }));
      setError(failure ?? "");
    });
  };

  return (
    <form className="pile g24" noValidate onChange={() => setError("")} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {review && count > 0 && (
        <div className="avertir" role="status">
          <strong>{count > 1 ? `${count} points à vérifier` : "1 point à vérifier"}</strong>
          <ul>
            {draft.doubts.map((d, i) => <li key={i}>{d}</li>)}
            {doubtful.map((r) => <li key={r.id}><a href={`#ingredient-${r.id}`}>{r.name || "Ingrédient"}</a></li>)}
          </ul>
        </div>
      )}
      <div className="champ">
        <label htmlFor="titre">Recette</label>
        <input className="saisie" id="titre" maxLength={120} placeholder="Ex : Curry de crevettes" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <CoursePicker value={course} onChange={setCourse} />
      <div className="carte rang compteur">
        <span className="etiquette plein">Recette prévue pour</span>
        <button type="button" className="btn compact rond" aria-label="Une personne de moins" onClick={() => setServings((n) => Math.max(1, n - 1))}><Icon name="moins" size={16} /></button>
        <output aria-live="polite" aria-label={people(servings)}>{servings}</output>
        <button type="button" className="btn compact rond" aria-label="Une personne de plus" onClick={() => setServings((n) => Math.min(100, n + 1))}><Icon name="plus" size={16} /></button>
      </div>
      <MenuCard>
        <Divider>Ingrédients</Divider>
        <p className="aide centre">Quantités pour {people(servings)}. Dans un menu, elles s’adaptent au nombre de personnes à table.</p>
        <div className="lignes">
          {rows.map((r) => (
            <div className="ingredient" key={r.id} id={`ingredient-${r.id}`}>
              <div className="rang">
                <input className="discret plein" aria-label="Ingrédient" placeholder="Nouvel ingrédient" maxLength={120} value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} />
                <Quantity name={r.name} quantity={r.quantity} unit={r.unit} doubtful={review && Boolean(r.doubt)} onChange={(c) => patch(r.id, { ...c, doubt: null })} />
                <button type="button" className="icone" aria-label={`Supprimer ${r.name || "cet ingrédient"}`} onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}><Icon name="croix" size={16} /></button>
              </div>
              {review && (r.doubt
                ? <p className="origine douteux">À vérifier{r.quote && <> · « {r.quote} »</>}<br />{r.doubt}</p>
                : <p className="origine">{r.quote ? `« ${r.quote} »` : "Ajouté à la main"}</p>)}
            </div>
          ))}
        </div>
        <button type="button" className="lien centre" onClick={() => setRows((r) => [...r, { id: nextId(), name: "", quantity: "", unit: "g", aisle: null, readName: "", quote: "", doubt: null }])}><Icon name="plus" size={16} />Ajouter un ingrédient</button>

        <Divider>Ustensiles</Divider>
        {tools.length > 0 && (
          <div className="etiquettes">
            {tools.map((t) => (
              <span className="ustensile" key={t.id}>{t.name}<button type="button" className="icone bleue" aria-label={`Retirer ${t.name}`} onClick={() => setTools((x) => x.filter((y) => y.id !== t.id))}><Icon name="croix" size={14} /></button></span>
            ))}
          </div>
        )}
        <div className="rang" style={{ gap: 6 }}>
          <input className="discret plein" aria-label="Nouvel ustensile" placeholder="Ajouter un ustensile…" maxLength={80} value={newTool} onChange={(e) => setNewTool(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTool(); } }} />
          <button type="button" className="icone bleue" aria-label="Ajouter l’ustensile" onClick={addTool}><Icon name="plus" /></button>
        </div>

        <Divider>Étapes</Divider>
        <ol className="pile g12">
          {steps.map((s, i) => (
            <li className="rang" key={s.id} style={{ alignItems: "flex-start", gap: 6 }}>
              <span className="numero" aria-hidden="true" style={{ paddingTop: 8 }}>{i + 1}</span>
              <textarea className="discret plein" aria-label={`Étape ${i + 1}`} rows={3} maxLength={2000} placeholder="Nouvelle étape" value={s.text} onChange={(e) => setSteps((x) => x.map((y) => (y.id === s.id ? { ...y, text: e.target.value } : y)))} />
              <button type="button" className="icone" aria-label={`Supprimer l’étape ${i + 1}`} onClick={() => setSteps((x) => x.filter((y) => y.id !== s.id))}><Icon name="croix" size={16} /></button>
            </li>
          ))}
        </ol>
        <button type="button" className="lien centre" onClick={() => setSteps((s) => [...s, { id: nextId(), text: "" }])}><Icon name="plus" size={16} />Ajouter une étape</button>
      </MenuCard>
      {error && <p className="erreur" role="alert">{error}</p>}
      <button className="btn principal" disabled={pending}>{submitLabel}</button>
    </form>
  );
}
