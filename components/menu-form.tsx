"use client";
import { useMemo, useState, useTransition } from "react";
import { createMenu, updateMenu, type MenuInput } from "@/lib/actions";
import { attempt } from "@/lib/attempt";
import { dayName, daysBetween, MOMENTS, MOMENT_LABELS } from "@/lib/domain/dates";
import { Divider } from "./ui";

type Lost = { slot: string; title: string; by: string };
type Props = { initial: { person: string; name: string; from: string; to: string; people: number | null; off: string[] }; menuId?: string; planned?: Lost[] };

export function MenuForm({ initial, menuId, planned = [] }: Props) {
  const [form, setForm] = useState({ ...initial, people: initial.people ? String(initial.people) : "" });
  const [off, setOff] = useState(() => new Set(initial.off));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));

  const days = useMemo(() => daysBetween(form.from, form.to), [form.from, form.to]);
  const kept = days.flatMap((d) => MOMENTS.map((m) => `${d}-${m}`)).filter((k) => !off.has(k));
  const lost = planned.filter((r) => !kept.includes(r.slot));
  const toggle = (key: string) => { setError(""); setOff((o) => { const n = new Set(o); if (!n.delete(key)) n.add(key); return n; }); };

  const submit = () => start(async () => {
    const input: MenuInput = { person: form.person, name: form.name, from: form.from, to: form.to, people: Number(form.people), slots: kept };
    setError((await attempt(() => (menuId ? updateMenu(menuId, input) : createMenu(input)))) ?? "");
  });

  return (
    <form className="pile g24" noValidate onChange={() => setError("")} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="champ">
        <label htmlFor="prenom">Votre prénom</label>
        <input className="saisie" id="prenom" autoComplete="given-name" maxLength={40} placeholder="Ex : Camille" value={form.person} onChange={(e) => set({ person: e.target.value })} />
      </div>
      <div className="champ">
        <label htmlFor="nom">Nom du menu</label>
        <input className="saisie" id="nom" maxLength={80} placeholder="Ex : Noël en Cévennes" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="dates">
        <div className="champ">
          <label htmlFor="du">Du</label>
          <input className="saisie" id="du" type="date" value={form.from} onChange={(e) => set({ from: e.target.value, to: !form.to || form.to < e.target.value ? e.target.value : form.to })} />
        </div>
        <div className="champ">
          <label htmlFor="au">Au</label>
          <input className="saisie" id="au" type="date" min={form.from || undefined} value={form.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
      </div>
      {days.length > 0 && (
        <div className="pile g8">
          <p className="aide centre">Touchez un créneau pour le retirer si vous mangez ailleurs.</p>
          {days.map((d) => (
            <div className="jour-repas" key={d}>
              <span>{dayName(d)}</span>
              {MOMENTS.map((m) => (
                <button key={m} type="button" className="choix" aria-label={`${dayName(d)}, ${m}`} aria-pressed={!off.has(`${d}-${m}`)} onClick={() => toggle(`${d}-${m}`)}>{MOMENT_LABELS[m]}</button>
              ))}
            </div>
          ))}
          <div aria-live="polite" style={{ marginTop: 10 }}><Divider as="p">{kept.length} repas à prévoir</Divider></div>
        </div>
      )}
      {lost.length > 0 && (
        <div className="avertir" role="status">
          <strong>{lost.length > 1 ? `${lost.length} recettes seront retirées du menu` : "1 recette sera retirée du menu"}</strong>
          {lost.map((r, i) => <p key={i}>{r.title} <span className="sous-titre">par {r.by}</span></p>)}
          <p className="note">Chaque recette reste dans les recettes de la personne qui l’a créée.</p>
        </div>
      )}
      <div className="champ">
        <label htmlFor="nb">Combien de personnes ?</label>
        <input className="saisie" id="nb" type="number" inputMode="numeric" min={1} max={100} placeholder="Ex : 8" value={form.people} onChange={(e) => set({ people: e.target.value })} />
      </div>
      {error && <p className="erreur" role="alert">{error}</p>}
      <button className="btn principal" disabled={pending}>{menuId ? "Enregistrer" : "Créer le menu"}</button>
    </form>
  );
}
